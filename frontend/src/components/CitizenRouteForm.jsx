import React, { useState } from 'react';
import AddressAutocomplete from './AddressAutocomplete';

const CitizenRouteForm = ({ onRouteCalculated, autoRouteData }) => {
    const [startPoint, setStartPoint] = useState(null);
    const [endPoint, setEndPoint] = useState(null);
    const [status, setStatus] = useState('');

    // Handle Auto-Routing from Chatbot
    React.useEffect(() => {
        if (autoRouteData) {
            setStartPoint(autoRouteData.start);
            setEndPoint(autoRouteData.end);
            handleNavigate(autoRouteData.start, autoRouteData.end);
        }
    }, [autoRouteData]);

    const handleNavigate = async (forceStart, forceEnd) => {
        const s = forceStart || startPoint;
        const e = forceEnd || endPoint;

        if (!s || !e) {
            setStatus('Please select start and destination');
            return;
        }

        setStatus('Calculating Route...');
        onRouteCalculated(null); // Clear previous route from the map immediately

        try {
            if (!window.google) {
                setStatus('Google Maps not loaded.');
                return;
            }

            const directionsService = new window.google.maps.DirectionsService();

            directionsService.route(
                {
                    origin: { lat: s.lat, lng: s.lng },
                    destination: { lat: e.lat, lng: e.lng },
                    travelMode: window.google.maps.TravelMode.DRIVING
                },
                (result, routeStatus) => {
                    if (routeStatus === 'OK') {
                        // Pass the Google Maps DirectionsResult to MapComponent
                        onRouteCalculated(result);
                        setStatus('Navigation Started.');
                        setTimeout(() => setStatus(''), 3000);
                    } else {
                        setStatus("No route found. (" + routeStatus + ")");
                    }
                }
            );

        } catch (error) {
            console.error("Failed to fetch Google route:", error);
            setStatus('Route calculation failed.');
        }
    };

    return (
        <div className="citizen-view-inline-form">
            <h2 style={{ fontSize: '1.2rem', marginBottom: '15px' }}>🚗 Citizen Navigation</h2>

            <div className="form-group">
                <AddressAutocomplete
                    label="Home / Start (e.g. PGCC)"
                    onSelect={setStartPoint}
                    initialValue={startPoint ? startPoint.name : ''}
                />
            </div>

            <div className="form-group">
                <AddressAutocomplete
                    label="Work / Destination (e.g. Bowie State)"
                    onSelect={setEndPoint}
                    initialValue={endPoint ? endPoint.name : ''}
                />
            </div>

            <button onClick={() => handleNavigate()} className="dispatch-btn">
                START NAVIGATION
            </button>

            {status && <div className="status-msg" style={{ marginTop: '10px' }}>{status}</div>}
        </div>
    );
};

export default CitizenRouteForm;
