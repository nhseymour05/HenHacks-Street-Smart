
import React, { useState, useRef, useEffect, useCallback } from 'react';
import axios from 'axios';

// Wake word — catches Chrome mishearings of "Navi"
const WAKE_REGEX = /nav(i|ee|ey|y|a)/i;
const SILENCE_DB = 12;
const SILENCE_MS = 1800;   // stop recording after 1.8s of quiet
const FOLLOWUP_TIMEOUT_MS = 5000;   // back-and-forth: listen 5s after response
const SAFETY_MS = 25000;

const MODE = { WAKE: 'wake', RECORDING: 'recording', PROCESSING: 'processing', FOLLOWUP: 'followup' };

export default function ChatWidget({ onRouteRequest, onFilterPotholes, onTogglePotholes, inline = false }) {
    const [isOpen, setIsOpen] = useState(false);
    const [messages, setMessages] = useState([
        { text: "Hi! I'm Navi. Say \"Navi\" or tap 🎤 to start.", isUser: false }
    ]);
    const [inputText, setInputText] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [uiMode, setUiMode] = useState(MODE.WAKE);
    const [liveTranscript, setLiveTranscript] = useState('');
    const [debugHear, setDebugHear] = useState('');

    // ── Refs (never cause re-renders, stable across effects) ────────────────
    const messagesEndRef = useRef(null);
    const modeRef = useRef(MODE.WAKE);
    const wakeRecRef = useRef(null);
    const liveRecRef = useRef(null);
    const mediaRecRef = useRef(null);
    const audioChunksRef = useRef([]);
    const audioCtxRef = useRef(null);
    const silenceTimerRef = useRef(null);
    const silenceRafRef = useRef(null);
    const safetyTimerRef = useRef(null);
    const isMountedRef = useRef(true);
    const activeAudioRef = useRef(null);
    const followupTimerRef = useRef(null);
    const autoTriggerTimerRef = useRef(null);

    // Callback refs — so the single useEffect can always call latest versions
    const parseTags_ref = useRef(null);
    const resetToWake_ref = useRef(null);
    const startCommandRecording_ref = useRef(null);
    const startFollowUp_ref = useRef(null);

    useEffect(() => { return () => { isMountedRef.current = false; }; }, []);

    // Reset backend simulation counter on mount
    useEffect(() => {
        axios.post('http://localhost:8000/voice-query/reset').catch(err => console.error("Could not reset simulation:", err));
    }, []);

    const scrollToBottom = () => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    useEffect(() => { scrollToBottom(); }, [messages, isOpen]);

    // ── Unlock AudioContext on first click ────────────────────────────────────
    const ensureAudio = () => {
        if (!audioCtxRef.current) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (AC) audioCtxRef.current = new AC();
        }
        audioCtxRef.current?.resume();
    };

    // ── Tag parser ────────────────────────────────────────────────────────────
    const parseTags = useCallback(async (text) => {
        let t = text;
        const rm = t.match(/\[ROUTE:\s*(.*?)\]/);
        if (rm?.[1]) {
            t = t.replace(rm[0], '').trim();
            if (onRouteRequest) {
                const parts = rm[1].split('|').map(s => s.trim());
                const ok = parts.length === 2 ? await onRouteRequest(parts[0], parts[1]) : await onRouteRequest(null, parts[0]);
                if (!ok) t = "I couldn't find that location.";
            }
            if (!t.trim()) t = 'Routing you now...';
        }
        const fm = t.match(/\[FILTER_POTHOLES:\s*(.*?)\]/);
        if (fm?.[1]) { t = t.replace(fm[0], '').trim(); onFilterPotholes?.(fm[1]); onTogglePotholes?.(true); }
        const hm = t.match(/\[HIDE_POTHOLES\]/);
        if (hm) { t = t.replace(hm[0], '').trim(); onTogglePotholes?.(false); }
        return t;
    }, [onRouteRequest, onFilterPotholes, onTogglePotholes]);
    useEffect(() => { parseTags_ref.current = parseTags; }, [parseTags]);

    // ── Reset to WAKE ─────────────────────────────────────────────────────────
    const resetToWake = useCallback(() => {
        clearTimeout(safetyTimerRef.current);
        clearTimeout(silenceTimerRef.current);
        clearTimeout(autoTriggerTimerRef.current);
        cancelAnimationFrame(silenceRafRef.current);
        silenceTimerRef.current = null;
        liveRecRef.current?.stop();
        liveRecRef.current = null;
        modeRef.current = MODE.WAKE;
        setUiMode(MODE.WAKE);
        setLiveTranscript('');
        // Boot the wake listener (via ref so the single effect can call it)
        setTimeout(() => wakeBootRef.current?.(), 200);
    }, []);
    useEffect(() => { resetToWake_ref.current = resetToWake; }, [resetToWake]);

    // ── Silence detection ─────────────────────────────────────────────────────
    const startSilenceDetection = (stream, onSilence, activeMode = MODE.RECORDING) => {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        const ctx = new AC();
        audioCtxRef.current = ctx;
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        ctx.createMediaStreamSource(stream).connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
            if (modeRef.current !== activeMode) return;
            analyser.getByteTimeDomainData(data);
            const rms = Math.sqrt(data.reduce((s, v) => s + (v - 128) ** 2, 0) / data.length);
            if (rms < SILENCE_DB) {
                if (!silenceTimerRef.current)
                    silenceTimerRef.current = setTimeout(() => { if (modeRef.current === activeMode) onSilence(); }, SILENCE_MS);
            } else {
                clearTimeout(silenceTimerRef.current);
                silenceTimerRef.current = null;
            }
            silenceRafRef.current = requestAnimationFrame(tick);
        };
        silenceRafRef.current = requestAnimationFrame(tick);
    };

    // ── Send audio → ElevenLabs STT → Gemini → ElevenLabs TTS ───────────────
    const sendToBackend = async (audioBlob, capturedTranscript) => {
        liveRecRef.current?.stop(); liveRecRef.current = null;
        setLiveTranscript('');
        modeRef.current = MODE.PROCESSING;
        setUiMode(MODE.PROCESSING);
        safetyTimerRef.current = setTimeout(() => resetToWake_ref.current?.(), SAFETY_MS);

        setMessages(prev => [...prev, { text: capturedTranscript || '🎤 Processing…', isUser: true, isVoiceIndicator: true }]);

        try {
            const formData = new FormData();
            formData.append('audio', audioBlob, 'command.webm');
            const res = await fetch('http://localhost:8000/voice-query', { method: 'POST', body: formData });
            if (!res.ok) throw new Error('Voice query failed');

            const transcript = res.headers.get('X-Transcript') || capturedTranscript || '(voice)';
            const rawAi = res.headers.get('X-AI-Response') || '';
            const aiText = await parseTags_ref.current?.(rawAi) ?? rawAi;
            const autoDelayStr = res.headers.get('X-Auto-Trigger-Delay');

            setMessages(prev => prev.map((m, i) =>
                i === prev.length - 1 && m.isVoiceIndicator ? { text: `🎤 "${transcript}"`, isUser: true } : m
            ));
            setMessages(prev => [...prev, { text: aiText || 'Done!', isUser: false, isVoice: true }]);

            const mp3Blob = await res.blob();
            const url = URL.createObjectURL(mp3Blob);
            if (activeAudioRef.current) activeAudioRef.current.pause();
            const audio = new Audio(url);
            activeAudioRef.current = audio;

            const done = () => {
                console.log('[Kevin] Audio finished...');
                clearTimeout(safetyTimerRef.current);

                if (autoDelayStr && parseInt(autoDelayStr) > 0) {
                    const delayMs = parseInt(autoDelayStr);
                    console.log(`[Navi] Scheduling automatic trigger in ${delayMs}ms`);
                    resetToWake_ref.current?.();
                    autoTriggerTimerRef.current = setTimeout(() => {
                        console.log('[Navi] Firing automatic trigger now');
                        const emptyBlob = new Blob([], { type: 'audio/webm' });
                        sendToBackend(emptyBlob, "(automatic)");
                    }, delayMs);
                } else {
                    console.log('[Kevin] starting follow-up window...');
                    startFollowUp_ref.current?.();
                }
            };

            // Absolute failsafe in case browser drops `onended` event entirely.
            const absoluteDoneTimer = setTimeout(() => {
                console.warn('[Kevin] absolute done timer fired over onended');
                done();
            }, 10000); // 10s max wait for the voice to finish talking

            const completeAudio = () => {
                clearTimeout(absoluteDoneTimer);
                done();
            };

            audio.onended = completeAudio;
            audio.onerror = (e) => {
                console.error('[Kevin] Audio playback error:', e);
                completeAudio();
            };

            const p = audio.play();
            if (p) p.catch((err) => {
                if (err.name === 'NotAllowedError') {
                    console.warn('[Kevin] Audio blocked by browser policy. User needs to click first.');
                    setMessages(prev => [...prev, { text: '🔇 Browser blocked audio. Please click the 🎤 button to unlock the microphone.', isUser: false }]);
                    resetToWake_ref.current?.();
                    return;
                }

                console.warn('[Kevin] Audio.play() blocked, trying AudioContext fallback...', err);
                const fallbackTimer = setTimeout(() => {
                    console.error('[Kevin] Fallback audio taking too long, forcing next state');
                    completeAudio();
                }, 4000);

                mp3Blob.arrayBuffer().then(buf => {
                    const ctx = audioCtxRef.current;
                    if (!ctx) {
                        clearTimeout(fallbackTimer);
                        console.error('[Kevin] No AudioContext for fallback');
                        completeAudio(); return;
                    }
                    if (ctx.state === 'suspended') {
                        // FIX: try to resume it before giving up
                        ctx.resume().then(() => {
                            ctx.decodeAudioData(buf, decoded => {
                                clearTimeout(fallbackTimer);
                                const src = ctx.createBufferSource();
                                src.buffer = decoded; src.connect(ctx.destination);
                                src.onended = completeAudio; src.start(0);
                            }, e => {
                                clearTimeout(fallbackTimer);
                                console.error('[Kevin] Decode fallback failed:', e);
                                completeAudio();
                            });
                        }).catch(() => {
                            console.warn('[Kevin] AudioContext is suspended. Fallback will likely be silent.');
                            clearTimeout(fallbackTimer);
                            completeAudio();
                        });
                        return;
                    }
                    ctx.decodeAudioData(buf, decoded => {
                        clearTimeout(fallbackTimer);
                        const src = ctx.createBufferSource();
                        src.buffer = decoded; src.connect(ctx.destination);
                        src.onended = completeAudio; src.start(0);
                    }, e => {
                        clearTimeout(fallbackTimer);
                        console.error('[Kevin] Decode fallback failed:', e);
                        completeAudio();
                    });
                }).catch(e => {
                    clearTimeout(fallbackTimer);
                    console.error('[Kevin] Fallback arrayBuffer failed:', e);
                    completeAudio();
                });
            });
        } catch (err) {
            console.error('[Kevin] sendToBackend Error:', err);
            setMessages(prev => prev.map((m, i) =>
                i === prev.length - 1 && m.isVoiceIndicator ? { text: capturedTranscript ? `🎤 "${capturedTranscript}"` : '🎤 (voice)', isUser: true } : m
            ));
            setMessages(prev => [...prev, { text: `Error: ${err.message}`, isUser: false }]);
            resetToWake_ref.current?.();
        }
    };

    // ── Follow-up conversation window (5s after Kevin responds) ──────────────
    const startFollowUp = useCallback(async () => {
        console.log('[Kevin] startFollowUp invoked');
        if (!isMountedRef.current) return;
        clearTimeout(followupTimerRef.current);
        modeRef.current = MODE.FOLLOWUP;
        setUiMode(MODE.FOLLOWUP);
        setIsOpen(true); // open widget so user sees FOLLOWUP state
        setLiveTranscript('');
        let capturedTranscript = '';
        let hasSpoken = false;

        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const recorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
            mediaRecRef.current = recorder;
            recorder.ondataavailable = e => { if (e.data.size > 0) audioChunksRef.current.push(e.data); };
            recorder.onstop = async () => {
                stream.getTracks().forEach(t => t.stop());
                cancelAnimationFrame(silenceRafRef.current);
                clearTimeout(silenceTimerRef.current);
                silenceTimerRef.current = null;
                clearTimeout(followupTimerRef.current);
                if (hasSpoken && audioChunksRef.current.length > 0) {
                    console.log('[Kevin] Followup recorded, sending to backend...');
                    const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
                    await sendToBackend(blob, capturedTranscript);
                } else {
                    console.log('[Kevin] No followup detected, returning to WAKE');
                    resetToWake_ref.current?.();
                }
            };
            audioChunksRef.current = [];
            recorder.start();

            // Live transcript
            const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
            if (SR) {
                const lr = new SR();
                lr.continuous = true; lr.interimResults = true; lr.lang = 'en-US';
                lr.onresult = event => {
                    let interim = '', final = '';
                    for (let i = event.resultIndex; i < event.results.length; i++) {
                        if (event.results[i].isFinal) final += event.results[i][0].transcript;
                        else interim += event.results[i][0].transcript;
                    }
                    if (final || interim) {
                        hasSpoken = true;
                        // Reset the 5s timeout if they are speaking
                        clearTimeout(followupTimerRef.current);
                        followupTimerRef.current = setTimeout(() => {
                            if (modeRef.current === MODE.FOLLOWUP) {
                                console.log('[Kevin] Followup timeout AFTER speaking. Stopping.');
                                recorder.stop();
                            }
                        }, FOLLOWUP_TIMEOUT_MS);
                    }
                    capturedTranscript += final;
                    setLiveTranscript(capturedTranscript + interim);
                };
                lr.onerror = e => console.warn('[Kevin] Followup SR Error:', e);
                try { lr.start(); liveRecRef.current = lr; } catch (e) {
                    console.warn('[Kevin] Followup SR start failed:', e);
                }
            }

            // Silence detection in FOLLOWUP mode — stops after SILENCE_MS of quiet
            startSilenceDetection(stream, () => {
                if (modeRef.current === MODE.FOLLOWUP) {
                    console.log('[Kevin] Silence detected in followup, stopping recorder.');
                    recorder.stop();
                }
            }, MODE.FOLLOWUP);

            // Hard 5s timeout — if no speech at all, go back to WAKE
            console.log('[Kevin] 5-second window started');
            followupTimerRef.current = setTimeout(() => {
                if (modeRef.current === MODE.FOLLOWUP) {
                    console.log('[Kevin] 5s elapsed with no speech, closing window.');
                    hasSpoken = false; // don't send empty audio
                    recorder.stop();
                }
            }, FOLLOWUP_TIMEOUT_MS);

        } catch (err) {
            console.error('[Kevin] startFollowUp Error:', err);
            resetToWake_ref.current?.();
        }
    }, []); // eslint-disable-line
    useEffect(() => { startFollowUp_ref.current = startFollowUp; }, [startFollowUp]);

    // ── Start MediaRecorder after wake word ───────────────────────────────────

    const startCommandRecording = useCallback(async () => {
        if (modeRef.current !== MODE.WAKE) return;
        clearTimeout(autoTriggerTimerRef.current);
        // Stop wake recognizer to free mic
        try { wakeRecRef.current?.stop(); wakeRecRef.current = null; } catch { }
        modeRef.current = MODE.RECORDING;
        setUiMode(MODE.RECORDING);
        setIsOpen(true);
        setLiveTranscript('');
        audioChunksRef.current = [];
        let capturedTranscript = '';

        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const recorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
            mediaRecRef.current = recorder;
            recorder.ondataavailable = e => { if (e.data.size > 0) audioChunksRef.current.push(e.data); };
            recorder.onstop = async () => {
                stream.getTracks().forEach(t => t.stop());
                cancelAnimationFrame(silenceRafRef.current);
                clearTimeout(silenceTimerRef.current);
                silenceTimerRef.current = null;
                const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
                await sendToBackend(blob, capturedTranscript);
            };
            recorder.start();
            startSilenceDetection(stream, () => { if (modeRef.current === MODE.RECORDING) recorder.stop(); });

            // Live transcript (display only)
            const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
            if (SR) {
                const lr = new SR();
                lr.continuous = true; lr.interimResults = true; lr.lang = 'en-US';
                lr.onresult = event => {
                    let interim = '', final = '';
                    for (let i = event.resultIndex; i < event.results.length; i++) {
                        if (event.results[i].isFinal) final += event.results[i][0].transcript;
                        else interim += event.results[i][0].transcript;
                    }
                    capturedTranscript += final;
                    setLiveTranscript(capturedTranscript + interim);
                };
                lr.onerror = () => { };
                try { lr.start(); liveRecRef.current = lr; } catch { }
            }
        } catch {
            setMessages(prev => [...prev, { text: '🎤 Mic access denied.', isUser: false }]);
            resetToWake_ref.current?.();
        }
    }, []); // eslint-disable-line
    useEffect(() => { startCommandRecording_ref.current = startCommandRecording; }, [startCommandRecording]);

    // ── SINGLE always-on wake word effect (REMOVED FOR SIMULATION) ───────────────
    // We are no longer auto-listening. The user will click the button manually.
    const wakeBootRef = useRef(null);
    useEffect(() => {
        wakeBootRef.current = () => { }; // No-op
    }, []);

    // ── Text chat ─────────────────────────────────────────────────────────────
    const handleSend = async () => {
        if (!inputText.trim()) return;
        const msg = inputText.trim();
        setMessages(prev => [...prev, { text: msg, isUser: true }]);
        setInputText(''); setIsLoading(true);
        try {
            const res = await axios.post('http://localhost:8000/chat/', { message: msg });
            const aiText = await parseTags(res.data.response);
            setMessages(prev => [...prev, { text: aiText, isUser: false, model: res.data.model_used }]);
        } catch { setMessages(prev => [...prev, { text: "Can't connect.", isUser: false }]); }
        finally { setIsLoading(false); }
    };
    const handleKeyPress = e => { if (e.key === 'Enter') handleSend(); };

    // ── UI ────────────────────────────────────────────────────────────────────
    const modeInfo = {
        [MODE.WAKE]: { label: 'Click 🎤 to start', color: '#6b7280' },
        [MODE.RECORDING]: { label: '🎤 Recording…', color: '#ef4444' },
        [MODE.PROCESSING]: { label: '⚙️ Processing…', color: '#a78bfa' },
        [MODE.FOLLOWUP]: { label: '👂 Listening for follow-up…', color: '#3b82f6' },
    }[uiMode];

    return (
        <div style={inline ? { display: 'flex', flexDirection: 'column', height: '100%', width: '100%', flex: 1 } : { position: 'fixed', bottom: '20px', right: '20px', zIndex: 9999, display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
            <style>{`
                @keyframes pulse { 0%,100%{opacity:1}50%{opacity:.4} }
                @keyframes blink { 0%,100%{opacity:1}50%{opacity:0}  }
            `}</style>

            {/* Status pill */}
            {(!inline || uiMode !== MODE.WAKE) && (
                <div style={{ marginBottom: '8px', padding: '5px 13px', borderRadius: '20px', background: '#1a1a1a', border: '1px solid #2a2a2a', fontSize: '0.72rem', color: modeInfo.color, display: 'flex', alignItems: 'center', gap: '6px', boxShadow: '0 2px 8px rgba(0,0,0,.3)', maxWidth: '300px', alignSelf: inline ? 'flex-start' : 'flex-end' }}>
                    <span style={{ fontSize: '0.55rem', flexShrink: 0, animation: 'pulse 1.5s ease-in-out infinite' }}>●</span>
                    <span style={{ flexShrink: 0 }}>{modeInfo.label}</span>
                    {uiMode === MODE.WAKE && debugHear && (
                        <span style={{ color: '#374151', fontStyle: 'italic', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>"{debugHear}"</span>
                    )}
                </div>
            )}

            {(isOpen || inline) && (
                <div style={{
                    width: inline ? '100%' : '360px',
                    height: inline ? '100%' : '510px',
                    flex: inline ? 1 : 'none',
                    backgroundColor: '#1a1a1a',
                    borderRadius: '20px',
                    boxShadow: inline ? 'none' : '0 8px 32px rgba(0,0,0,.6)',
                    overflow: 'hidden', display: 'flex', flexDirection: 'column',
                    border: inline ? 'none' : '1px solid #2a2a2a',
                    marginBottom: inline ? '0' : '12px'
                }}>
                    {/* Header */}
                    <div style={{ padding: '14px 16px', background: 'linear-gradient(135deg,#7c3aed,#4f46e5)', color: 'white', fontWeight: '600', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="white">
                                <path d="M12 14.5C13.84 14.5 15.33 13.04 15.33 11.25V4.25C15.33 2.46 13.84 1 12 1C10.16 1 8.67 2.46 8.67 4.25V11.25C8.67 13.04 10.16 14.5 12 14.5Z" />
                                <path d="M19.17 11.25C19.17 15.12 16.03 18.25 12.17 18.25C9.94 18.25 7.97 17.21 6.69 15.59L5.08 17.2C6.72 19.17 9.18 20.44 11.97 20.55V23H14V20.55C17.94 20.12 21 16.87 21 12.91H19.17V11.25Z" />
                            </svg>
                            Navi — RoadGuardian AI
                            {uiMode === MODE.RECORDING && <span style={{ fontSize: '0.7rem', background: 'rgba(239,68,68,.2)', color: '#fca5a5', padding: '2px 8px', borderRadius: '20px', animation: 'pulse 1s ease infinite' }}>● REC</span>}
                            {uiMode === MODE.PROCESSING && <span style={{ fontSize: '0.7rem', background: 'rgba(167,139,250,.2)', color: '#c4b5fd', padding: '2px 8px', borderRadius: '20px', animation: 'pulse 1s ease infinite' }}>● PROCESSING</span>}
                        </div>
                        {!inline && (
                            <button onClick={() => setIsOpen(false)} style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer', fontSize: '1.1rem', opacity: .8 }}>✖</button>
                        )}
                    </div>

                    {/* Messages */}
                    <div style={{ flex: 1, padding: '14px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {messages.map((msg, i) => (
                            <div key={i} style={{ alignSelf: msg.isUser ? 'flex-end' : 'flex-start', maxWidth: '82%', background: msg.isUser ? '#7c3aed' : '#2a2a2a', color: 'white', padding: '10px 14px', borderRadius: '16px', borderBottomRightRadius: msg.isUser ? '4px' : '16px', borderBottomLeftRadius: msg.isUser ? '16px' : '4px', fontSize: '0.88rem', lineHeight: 1.45 }}>
                                {msg.isVoice && !msg.isUser && <span style={{ fontSize: '0.68rem', opacity: .6, display: 'block', marginBottom: '3px' }}>🔊 Voice response</span>}
                                {msg.text}
                                {!msg.isUser && msg.model && <div style={{ fontSize: '0.68rem', opacity: .4, marginTop: '4px' }}>via {msg.model}</div>}
                            </div>
                        ))}
                        {(isLoading || uiMode === MODE.PROCESSING) && (
                            <div style={{ alignSelf: 'flex-start', background: '#2a2a2a', color: '#aaa', padding: '10px 14px', borderRadius: '16px', fontSize: '0.82rem' }}>
                                {uiMode === MODE.PROCESSING ? '🔊 Generating response…' : 'Typing…'}
                            </div>
                        )}
                        <div ref={messagesEndRef} />
                    </div>

                    {/* Live transcript strip */}
                    {uiMode === MODE.RECORDING && (
                        <div style={{ padding: '10px 14px', background: 'rgba(239,68,68,.07)', borderTop: '1px solid rgba(239,68,68,.2)', fontSize: '0.85rem', minHeight: '38px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ animation: 'blink 1s step-start infinite', color: '#ef4444' }}>●</span>
                            <span style={{ flex: 1, color: liveTranscript ? '#fca5a5' : '#9ca3af', fontStyle: liveTranscript ? 'normal' : 'italic' }}>{liveTranscript || 'Listening…'}</span>
                        </div>
                    )}

                    {/* Input */}
                    <div style={{ padding: '12px', borderTop: '1px solid #2a2a2a', display: 'flex', gap: '8px', background: '#1e1e1e', alignItems: 'center' }}>
                        <button
                            onClick={() => {
                                ensureAudio();
                                if (uiMode === MODE.RECORDING) mediaRecRef.current?.stop();
                                else if (uiMode === MODE.PROCESSING) resetToWake_ref.current?.(); // Force escape from processing
                                else if (uiMode === MODE.WAKE || uiMode === MODE.FOLLOWUP) startCommandRecording();
                            }}
                            style={{ width: '38px', height: '38px', borderRadius: '50%', flexShrink: 0, background: uiMode === MODE.RECORDING ? 'rgba(239,68,68,0.18)' : '#2a2a2a', border: `2px solid ${uiMode === MODE.RECORDING ? '#ef4444' : '#6b7280'}`, color: uiMode === MODE.RECORDING || uiMode === MODE.PROCESSING ? '#ef4444' : '#6b7280', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', animation: uiMode === MODE.RECORDING ? 'pulse 1s ease-in-out infinite' : 'none', transition: 'all 0.2s', opacity: uiMode === MODE.PROCESSING ? 0.4 : 1 }}
                        >
                            {uiMode === MODE.RECORDING
                                ? <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="4" width="16" height="16" rx="2" /></svg>
                                : <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm-1-9c0-.55.45-1 1-1s1 .45 1 1v6c0 .55-.45 1-1 1s-1-.45-1-1V5zm6 6c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z" /></svg>
                            }
                        </button>
                        <input type="text" value={inputText} onChange={e => setInputText(e.target.value)} onKeyPress={handleKeyPress}
                            placeholder={uiMode === MODE.RECORDING ? 'Recording… click ■ to stop' : 'Or type to Navi…'}
                            disabled={uiMode === MODE.RECORDING}
                            style={{ flex: 1, padding: '10px 14px', borderRadius: '20px', border: `1px solid ${uiMode === MODE.RECORDING ? 'rgba(239,68,68,.3)' : '#3a3a3a'}`, background: '#111', color: uiMode === MODE.RECORDING ? '#6b7280' : 'white', outline: 'none', fontSize: '0.88rem' }}
                        />
                        <button onClick={handleSend} disabled={uiMode === MODE.RECORDING} style={{ background: '#7c3aed', color: 'white', border: 'none', borderRadius: '50%', width: '38px', height: '38px', cursor: uiMode === MODE.RECORDING ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, opacity: uiMode === MODE.RECORDING ? 0.4 : 1 }}>➤</button>
                    </div>
                </div>
            )}

            {/* FAB */}
            <button
                onClick={() => { ensureAudio(); setIsOpen(o => !o); }}
                style={{ width: '60px', height: '60px', borderRadius: '50%', background: uiMode === MODE.RECORDING ? 'linear-gradient(135deg,#dc2626,#ef4444)' : uiMode === MODE.PROCESSING ? 'linear-gradient(135deg,#6d28d9,#7c3aed)' : 'linear-gradient(135deg,#7c3aed,#4f46e5)', border: 'none', boxShadow: '0 4px 20px rgba(124,58,237,.5)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.3s' }}
                onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.1)'}
                onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
            >
                <svg width="28" height="28" viewBox="0 0 24 24" fill="white">
                    <path d="M12 14.5C13.84 14.5 15.33 13.04 15.33 11.25V4.25C15.33 2.46 13.84 1 12 1C10.16 1 8.67 2.46 8.67 4.25V11.25C8.67 13.04 10.16 14.5 12 14.5Z" />
                    <path d="M19.17 11.25C19.17 15.12 16.03 18.25 12.17 18.25C9.94 18.25 7.97 17.21 6.69 15.59L5.08 17.2C6.72 19.17 9.18 20.44 11.97 20.55V23H14V20.55C17.94 20.12 21 16.87 21 12.91H19.17V11.25Z" />
                </svg>
            </button>
        </div>
    );
}
