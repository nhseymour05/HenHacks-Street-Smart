import React, { useState } from 'react';
import { submitRoute } from '../api';

const TrafficCamera = () => {
    // Pre-filled locations as requested
    const [vehicleId, setVehicleId] = useState('AMB-CAM-01');
    const [startName, setStartName] = useState('PGCC Library Accokeek Hall, Largo, MD 20774');
    const [endName, setEndName] = useState("Children's National Hospital, 111 Michigan Ave NW, Washington, DC 20010");

    // Coordinates are hardcoded for reliability in this specific demo flow
    // (PGCC Library approx)
    const startCoords = { lat: 38.8997, lng: -76.8247 };
    // (Children's National approx)
    const endCoords = { lat: 38.9276, lng: -77.0146 };

    const [status, setStatus] = useState('');

    const handleSpawn = async () => {
        setStatus('Detecting Emergency Vehicle...');

        // Simulate AI processing delay
        setTimeout(async () => {
            setStatus('Calculating Route...');

            let routePolyline = "";
            try {
                const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${startCoords.lng},${startCoords.lat};${endCoords.lng},${endCoords.lat}?overview=full&geometries=geojson`;
                const response = await fetch(osrmUrl);
                const data = await response.json();

                if (data.routes && data.routes.length > 0) {
                    const coordinates = data.routes[0].geometry.coordinates;
                    const latLngs = coordinates.map(coord => [coord[1], coord[0]]);
                    routePolyline = JSON.stringify(latLngs);
                }
            } catch (e) {
                console.error("Routing failed", e);
            }

            const newRoute = {
                vehicle_id: vehicleId,
                start_lat: startCoords.lat,
                start_lng: startCoords.lng,
                end_lat: endCoords.lat,
                end_lng: endCoords.lng,
                route_polyline: routePolyline,
                expires_in_minutes: 30
            };

            try {
                await submitRoute(newRoute);
                setStatus('🚑 AMBULANCE DEPLOYED! Route Broadcasted.');
                setTimeout(() => setStatus(''), 5000);
            } catch (error) {
                setStatus('Deployment Failed.');
            }

        }, 1500); // 1.5s delay for effect
    };

    return (
        <div className="traffic-cam-view" style={{ padding: '20px', color: 'white', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <h2>🚦 Live Traffic Feed - Camera 04</h2>

            <div className="camera-feed" style={{ position: 'relative', border: '5px solid #333', marginBottom: '20px' }}>
                <img src="/traffic_cam.png" alt="Traffic Camera" style={{ maxWidth: '100%', maxHeight: '600px', display: 'block' }} />
                <div style={{ position: 'absolute', top: '10px', right: '10px', background: 'red', color: 'white', padding: '5px 10px', fontWeight: 'bold', animation: 'blink 1s infinite' }}>LIVE</div>
                <div style={{ position: 'absolute', top: '10px', left: '10px', background: 'rgba(0,0,0,0.7)', color: '#0f0', padding: '5px', fontFamily: 'monospace' }}>
                    CAM-04 | {new Date().toLocaleTimeString()}
                </div>
            </div>

            <div className="control-panel" style={{ background: '#222', padding: '20px', borderRadius: '8px', width: '100%', maxWidth: '600px', border: '1px solid #444' }}>
                <h3 style={{ margin: '0 0 15px 0', borderBottom: '1px solid #444', paddingBottom: '10px' }}>AI Detection & Dispatch</h3>

                <div className="form-group">
                    <label>Detected Vehicle ID:</label>
                    <input type="text" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)} style={{ width: '95%', padding: '8px', background: '#111', border: '1px solid #555', color: '#0f0' }} />
                </div>

                <div className="form-group">
                    <label>Projected Start:</label>
                    <input type="text" value={startName} onChange={(e) => setStartName(e.target.value)} style={{ width: '95%', padding: '8px', background: '#333', border: '1px solid #555', color: 'white' }} />
                </div>

                <div className="form-group">
                    <label>Projected Destination:</label>
                    <input type="text" value={endName} onChange={(e) => setEndName(e.target.value)} style={{ width: '95%', padding: '8px', background: '#333', border: '1px solid #555', color: 'white' }} />
                </div>

                <button onClick={handleSpawn} className="dispatch-btn" style={{ marginTop: '15px', background: '#ff4d4d', fontSize: '1.2rem' }}>
                    Dispatch Ambulance
                </button>

                {status && <div style={{ marginTop: '15px', fontSize: '1.2rem', color: '#0f0', fontWeight: 'bold' }}>{status}</div>}
            </div>
        </div>
    );
};

export default TrafficCamera;
