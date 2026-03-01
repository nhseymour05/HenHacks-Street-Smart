import React, { useState, useRef, useEffect } from 'react';
import { Autocomplete } from '@react-google-maps/api';

const MapSearchOverlay = ({
    onPlaceSelected,
    onRouteCalculated,
    showTraffic,
    onToggleTraffic,
    showTransit,
    onToggleTransit
}) => {
    const [query, setQuery] = useState('');
    const [placeDetails, setPlaceDetails] = useState(null);
    const [isDirectionsMode, setIsDirectionsMode] = useState(false);

    // Routing states
    const [startQuery, setStartQuery] = useState('');
    const [startPlace, setStartPlace] = useState(null);
    const [endQuery, setEndQuery] = useState('');
    const [endPlace, setEndPlace] = useState(null);
    const [routeData, setRouteData] = useState(null); // Stores DirectionsResult

    const searchAutocompleteRef = useRef(null);
    const startAutocompleteRef = useRef(null);
    const endAutocompleteRef = useRef(null);

    // --- Initial Search Handlers ---
    const onSearchLoad = (autocomplete) => {
        searchAutocompleteRef.current = autocomplete;
    };

    const onPlaceChanged = () => {
        if (searchAutocompleteRef.current !== null) {
            const place = searchAutocompleteRef.current.getPlace();
            if (place.geometry && place.geometry.location) {
                const lat = place.geometry.location.lat();
                const lng = place.geometry.location.lng();
                const name = place.name || place.formatted_address;

                setQuery(name);
                setPlaceDetails(place);

                // Pre-fill end place for directions
                setEndQuery(name);
                setEndPlace({ lat, lng, name });

                if (onPlaceSelected) {
                    onPlaceSelected({ lat, lng, name });
                }
            }
        }
    };

    const handleClosePanel = () => {
        setPlaceDetails(null);
        setQuery('');
        if (onPlaceSelected) {
            onPlaceSelected(null);
        }
    };

    const openDirections = () => {
        setIsDirectionsMode(true);
        setRouteData(null); // Clear previous route data
        if (placeDetails && placeDetails.geometry) {
            setEndQuery(placeDetails.name || placeDetails.formatted_address);
            setEndPlace({
                lat: placeDetails.geometry.location.lat(),
                lng: placeDetails.geometry.location.lng(),
                name: placeDetails.name
            });
        }
        // Auto-populate start location to immediately trigger directions
        setStartQuery("Your location");
        setStartPlace({ lat: 38.8997, lng: -76.8247, name: "Your location" }); // Mock PGCC
    };

    // --- Directions Handlers ---
    const onStartLoad = (autocomplete) => { startAutocompleteRef.current = autocomplete; };
    const onEndLoad = (autocomplete) => { endAutocompleteRef.current = autocomplete; };

    const onStartChanged = () => {
        if (startAutocompleteRef.current !== null) {
            const place = startAutocompleteRef.current.getPlace();
            if (place.geometry && place.geometry.location) {
                setStartQuery(place.name || place.formatted_address);
                setStartPlace({
                    lat: place.geometry.location.lat(),
                    lng: place.geometry.location.lng(),
                    name: place.name
                });
            }
        }
    };

    const onEndChanged = () => {
        if (endAutocompleteRef.current !== null) {
            const place = endAutocompleteRef.current.getPlace();
            if (place.geometry && place.geometry.location) {
                setEndQuery(place.name || place.formatted_address);
                setEndPlace({
                    lat: place.geometry.location.lat(),
                    lng: place.geometry.location.lng(),
                    name: place.name
                });
            }
        }
    };

    const calculateRoute = () => {
        if (startPlace && endPlace && window.google) {
            // Immediately clear the old route data so it disappears while the new one is calculating
            setRouteData(null);
            if (onRouteCalculated) {
                onRouteCalculated(null);
            }

            const directionsService = new window.google.maps.DirectionsService();
            directionsService.route(
                {
                    origin: { lat: startPlace.lat, lng: startPlace.lng },
                    destination: { lat: endPlace.lat, lng: endPlace.lng },
                    travelMode: window.google.maps.TravelMode.DRIVING,
                    provideRouteAlternatives: true
                },
                (result, status) => {
                    if (status === 'OK') {
                        setRouteData(result);
                        if (onRouteCalculated) {
                            onRouteCalculated(result);
                        }
                    } else {
                        console.error('Routing failed:', status);
                    }
                }
            );
        }
    };

    // Auto-calculate once when directions mode is opened with pre-filled locations
    useEffect(() => {
        if (isDirectionsMode && startPlace && endPlace) {
            calculateRoute();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isDirectionsMode]);

    if (isDirectionsMode) {
        return (
            <div className="directions-panel">
                <div className="directions-header">
                    <button className="back-btn" onClick={() => setIsDirectionsMode(false)} title="Back">
                        <span className="back-icon">←</span>
                    </button>
                    <div className="travel-modes">
                        <button className="mode-btn active" title="Driving"><span className="mode-icon">🚗</span></button>
                        <button className="mode-btn" title="Transit"><span className="mode-icon">🚆</span></button>
                        <button className="mode-btn" title="Walking"><span className="mode-icon">🚶</span></button>
                        <button className="mode-btn" title="Cycling"><span className="mode-icon">🚲</span></button>
                        <button className="mode-btn" title="Flights"><span className="mode-icon">✈️</span></button>
                    </div>
                </div>

                <div className="route-inputs-container">
                    <div className="route-timeline">
                        <div className="dot start-dot"></div>
                        <div className="line"></div>
                        <div className="dot end-dot"></div>
                    </div>
                    <div className="route-inputs">
                        <Autocomplete onLoad={onStartLoad} onPlaceChanged={onStartChanged}>
                            <input
                                type="text"
                                className="route-input"
                                placeholder="Choose starting point..."
                                value={startQuery}
                                onChange={(e) => setStartQuery(e.target.value)}
                            />
                        </Autocomplete>
                        <Autocomplete onLoad={onEndLoad} onPlaceChanged={onEndChanged}>
                            <input
                                type="text"
                                className="route-input"
                                placeholder="Choose destination..."
                                value={endQuery}
                                onChange={(e) => setEndQuery(e.target.value)}
                            />
                        </Autocomplete>
                    </div>
                    <button className="swap-btn" title="Swap start and destination">⇅</button>
                </div>

                {/* Get Directions button */}
                <button
                    className="get-directions-btn"
                    onClick={calculateRoute}
                    disabled={!startPlace || !endPlace}
                    title="Calculate route"
                >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style={{ marginRight: '8px' }}>
                        <path d="M21.71 11.29l-9-9a1 1 0 0 0-1.42 0l-9 9a1 1 0 0 0 0 1.42l9 9a1 1 0 0 0 1.42 0l9-9a1 1 0 0 0 0-1.42zm-11.71 7.3L4.41 12 10 6.41V10h4v4h-4v3.59z" />
                    </svg>
                    Get Directions
                </button>


                {!routeData ? (
                    <div className="recent-locations-list">
                        <div className="recent-item" onClick={() => {
                            setStartQuery("Your location");
                            // Mocking "Your location" to PGCC for demo purposes
                            setStartPlace({ lat: 38.8997, lng: -76.8247, name: "Your location" });
                        }}>
                            <div className="recent-icon current-loc">🎯</div>
                            <div className="recent-details">
                                <span className="recent-title">Your location</span>
                            </div>
                        </div>
                        {/* Mocked recent places */}
                        <div className="recent-item">
                            <div className="recent-icon time">🕒</div>
                            <div className="recent-details">
                                <span className="recent-title">Home</span>
                                <span className="recent-subtitle">18616 Blue Violet Lane, Gaithersburg, MD</span>
                            </div>
                        </div>
                        <div className="recent-item">
                            <div className="recent-icon time">🕒</div>
                            <div className="recent-details">
                                <span className="recent-title">University of Maryland, Baltimore County</span>
                                <span className="recent-subtitle">The Commons, Hilltop Circle, Baltimore, MD</span>
                                <span className="recent-status open">Open 24 hours</span>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="route-results-list">
                        <div className="route-actions-row">
                            <button className="route-action-btn">
                                <span className="action-icon">📱</span>
                                Send directions to your phone
                            </button>
                            <button className="route-action-btn" onClick={() => navigator.clipboard.writeText(window.location.href)}>
                                <span className="action-icon">🔗</span>
                                Copy link
                            </button>
                        </div>

                        {routeData.routes.map((route, index) => (
                            <div key={index} className={`route-option-card ${index === 0 ? 'fastest' : ''}`}>
                                <div className="route-option-header">
                                    <span className="route-mode-icon">🚗</span>
                                    <span className="route-via">via {route.summary}</span>
                                </div>
                                <div className="route-option-details">
                                    {index === 0 && <span className="route-badge">Fastest route, the usual traffic</span>}
                                    <div className="route-stats">
                                        <span className="route-duration">{route.legs[0].duration.text}</span>
                                        <span className="route-distance">{route.legs[0].distance.text}</span>
                                    </div>
                                </div>
                                <div className="route-option-footer">
                                    <button className="text-btn">Details</button>
                                    <button className="text-btn">Preview</button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        );
    }

    return (
        <div className="map-search-overlay">
            <div className="search-bar-container">
                <Autocomplete
                    onLoad={onSearchLoad}
                    onPlaceChanged={onPlaceChanged}
                    className="search-autocomplete"
                    fields={['name', 'geometry', 'formatted_address', 'photos', 'formatted_phone_number', 'website', 'rating']}
                >
                    <div className="search-input-wrapper">
                        {/* Search Icon */}
                        <svg className="search-icon" viewBox="0 0 24 24">
                            <path d="M15.5 14h-.8l-.3-.3A6.5 6.5 0 1 0 14 15.5l.3.3v.8l5 5 1.5-1.5-5-5zm-6 0A4.5 4.5 0 1 1 10 5a4.5 4.5 0 0 1-.5 9z" />
                        </svg>

                        {/* Input */}
                        <input
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search Google Maps"
                            className="search-input"
                        />

                        {/* Right Button */}
                        <button className="directions-btn" title="Directions" onClick={openDirections}>
                            <svg viewBox="0 0 24 24">
                                <path d="M10 17l5-5-5-5v10z" />
                            </svg>
                        </button>
                    </div>
                </Autocomplete>
            </div>
            <div className="quick-filters">
                <button className={`filter-pill ${showTraffic ? 'active-filter' : ''}`} onClick={onToggleTraffic}>
                    🚦 Traffic
                </button>
                <button className={`filter-pill ${showTransit ? 'active-filter' : ''}`} onClick={onToggleTransit}>
                    🚆 Transit
                </button>
                <button className="filter-pill">🚧 Potholes</button>
                <button className="filter-pill">⛽ Gas</button>
            </div>

            {/* Place Details Panel */}
            {placeDetails && (
                <div className="place-details-panel">
                    <div className="place-drag-handle"></div>

                    <div className="place-header">
                        <div className="place-title-row">
                            <h2 className="place-name">{placeDetails.name}</h2>
                            <div className="place-top-actions">
                                <button className="icon-btn" title="Save">
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M17 3H7c-1.1 0-1.99.9-1.99 2L5 21l7-3 7 3V5c0-1.1-.9-2-2-2zm0 15l-5-2.18L7 18V5h10v13z" /></svg>
                                </button>
                                <button className="icon-btn" title="Share" onClick={() => navigator.clipboard.writeText(window.location.href)}>
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92 1.61 0 2.92-1.31 2.92-2.92s-1.31-2.92-2.92-2.92z" /></svg>
                                </button>
                                <button className="icon-btn" title="Close" onClick={handleClosePanel}>
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" /></svg>
                                </button>
                            </div>
                        </div>

                        <div className="place-subinfo">
                            <span className="rating-text">{placeDetails.rating || '4.1'}</span>
                            <span className="rating-stars">★★★★<span className="star-half">★</span></span>
                            <span className="review-count">({placeDetails.user_ratings_total || '13'})</span>
                            <span className="dot-sep">·</span>
                            <span className="travel-time">🚗 7 min</span>
                        </div>
                        <div className="place-type">
                            <span>Convenience store</span>
                            <span className="dot-sep">·</span>
                            <span className="accessibility-icon">♿</span>
                        </div>
                        <div className="place-status open">Open 24 hours</div>
                    </div>

                    <div className="place-content">
                        <div className="place-actions-scroll">
                            <button className="pill-action-btn primary" title="Directions" onClick={openDirections}>
                                <span className="action-icon">
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                                        <path d="M19.43 12.98c.04-.32.07-.64.07-.98s-.03-.66-.07-.98l2.11-1.65c.19-.15.24-.42.12-.64l-2-3.46c-.12-.22-.39-.3-.61-.22l-2.49 1c-.52-.4-1.08-.73-1.69-.98l-.38-2.65C14.46 2.18 14.25 2 14 2h-4c-.25 0-.46.18-.49.42l-.38 2.65c-.61.25-1.17.59-1.69.98l-2.49-1c-.23-.09-.49 0-.61.22l-2 3.46c.13.22.07.49-.12.64l-2.11-1.65zM12 15.5c-1.93 0-3.5-1.57-3.5-3.5s1.57-3.5 3.5-3.5 3.5 1.57 3.5 3.5-1.57 3.5-3.5 3.5z" />
                                    </svg>
                                </span>
                                Directions
                            </button>
                            <button className="pill-action-btn" title="Start" onClick={openDirections}>
                                <span className="action-icon">
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                                        <path d="M12 2L4.5 20.29l.71.71L12 18l6.79 3 .71-.71z" />
                                    </svg>
                                </span>
                                Start
                            </button>
                            <button className="pill-action-btn" title="Ask">
                                <span className="action-icon">
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                                        <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM9 17H7v-2h2v2zm0-4H7V7h2v6zm6 4h-2v-2h2v2zm0-4h-2V7h2v6z" />
                                    </svg>
                                </span>
                                Ask
                            </button>
                            <button className="pill-action-btn" title="Call">
                                <span className="action-icon">
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                                        <path d="M20.01 15.38c-1.23 0-2.42-.2-3.53-.56-.35-.12-.74-.03-1.01.24l-1.57 1.97c-2.83-1.35-5.48-3.9-6.89-6.83l1.95-1.66c.27-.28.35-.67.24-1.02-.37-1.11-.56-2.3-.56-3.53 0-.54-.45-.99-.99-.99H4.19C3.65 3 3 3.24 3 3.99 3 13.28 10.73 21 20.01 21c.71 0 .99-.63.99-1.18v-3.45c0-.54-.45-.99-.99-.99z" />
                                    </svg>
                                </span>
                                Call
                            </button>
                        </div>

                        {/* Photos moved to bottom */}
                        {placeDetails.photos && placeDetails.photos.length > 0 && (
                            <div className="place-photos-gallery">
                                <div
                                    className="place-photo-card"
                                    style={{ backgroundImage: `url(${placeDetails.photos[0].getUrl({ maxWidth: 400 })})` }}
                                ></div>
                                {placeDetails.photos.length > 1 && (
                                    <div
                                        className="place-photo-card"
                                        style={{ backgroundImage: `url(${placeDetails.photos[1].getUrl({ maxWidth: 400 })})` }}
                                    ></div>
                                )}
                            </div>
                        )}

                        <div className="place-info-list">
                            {placeDetails.formatted_address && (
                                <div className="info-item">
                                    <span className="info-icon">📍</span>
                                    <span>{placeDetails.formatted_address}</span>
                                </div>
                            )}
                            {placeDetails.formatted_phone_number && (
                                <div className="info-item">
                                    <span className="info-icon">📞</span>
                                    <span>{placeDetails.formatted_phone_number}</span>
                                </div>
                            )}
                            {placeDetails.website && (
                                <div className="info-item">
                                    <span className="info-icon">🌐</span>
                                    <a href={placeDetails.website} target="_blank" rel="noopener noreferrer">Website</a>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default MapSearchOverlay;
