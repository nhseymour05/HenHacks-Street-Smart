import React, { useState } from 'react';
import { submitRoute, api } from '../api';
import AddressAutocomplete from './AddressAutocomplete';

const DispatchForm = () => {
    const [vehicleId, setVehicleId] = useState('');
    const [status, setStatus] = useState('');
    const [startPoint, setStartPoint] = useState(null);
    const [endPoint, setEndPoint] = useState(null);

    const handleDispatch = async () => {
        if (!vehicleId) {
            setStatus('Please enter Vehicle ID');
            return;
        }
        if (!startPoint || !endPoint) {
            setStatus('Please select start and destination');
            return;
        }

        setStatus('Calculating Route...');

        // Default Fallback: Route in Bowie (BSU to PGCC approx)
        let routePolyline = "";

        try {
            // Fetch real route from OSRM
            const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${startPoint.lng},${startPoint.lat};${endPoint.lng},${endPoint.lat}?overview=full&geometries=geojson`;

            const response = await fetch(osrmUrl);
            if (!response.ok) throw new Error("OSRM Network response was not ok");

            const data = await response.json();

            if (data.routes && data.routes.length > 0) {
                const coordinates = data.routes[0].geometry.coordinates;
                // OSRM returns [lng, lat], Leaflet needs [lat, lng]
                const latLngs = coordinates.map(coord => [coord[1], coord[0]]);
                routePolyline = JSON.stringify(latLngs);
            } else {
                console.warn("OSRM returned no routes.");
                setStatus("No route found between points.");
                return;
            }

        } catch (error) {
            console.error("Failed to fetch OSRM route:", error);
            setStatus('Route calculation failed.');
            return;
        }

        setStatus('Dispatching...');

        const newRoute = {
            vehicle_id: vehicleId,
            start_lat: startPoint.lat,
            start_lng: startPoint.lng,
            end_lat: endPoint.lat,
            end_lng: endPoint.lng,
            route_polyline: routePolyline,
            expires_in_minutes: 15
        };

        try {
            await submitRoute(newRoute);
            setStatus('Route Broadcasted Successfully!');
            setTimeout(() => setStatus(''), 3000);
            setVehicleId('');
            // Optional: Clear inputs if desired
            // setStartPoint(null); setEndPoint(null);
        } catch (error) {
            console.error("Error dispatching:", error);
            setStatus('Failed to dispatch route.');
        }
    };

    const handleClearRoutes = async () => {
        try {
            await api.delete('/routes/');
            setStatus('All routes cleared.');
        } catch (error) {
            console.error("Failed to clear routes:", error);
        }
    };

    return (
        <div className="dispatch-form">
            <h2>🚑 Dispatch Emergency Vehicle</h2>

            <div className="form-group">
                <label>Vehicle ID:</label>
                <input
                    type="text"
                    value={vehicleId}
                    onChange={(e) => setVehicleId(e.target.value)}
                    placeholder="e.g. AMB-01"
                />
            </div>

            <div className="form-group">
                <AddressAutocomplete
                    label="Start Location (e.g. PGCC)"
                    onSelect={setStartPoint}
                />
            </div>

            <div className="form-group">
                <AddressAutocomplete
                    label="Destination (e.g. Bowie State)"
                    onSelect={setEndPoint}
                />
            </div>

            <button onClick={handleDispatch} className="dispatch-btn">
                BROADCAST ACTIVE ROUTE
            </button>

            <button onClick={handleClearRoutes} className="clear-btn" style={{ marginTop: '10px', background: '#555', width: '100%', padding: '10px', border: 'none', color: 'white', cursor: 'pointer', borderRadius: '4px' }}>
                CLEAR ALL ROUTES
            </button>

            {status && <div className="status-msg">{status}</div>}
        </div>
    );
};

export default DispatchForm;
