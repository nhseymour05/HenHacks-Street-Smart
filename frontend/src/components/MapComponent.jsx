import React, { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { GoogleMap, Polyline, Marker, TrafficLayer, TransitLayer } from '@react-google-maps/api';
import PotholeLayer from './PotholeLayer';
import { getRoutes } from '../api';

const darkMapStyle = [
    { elementType: "geometry", stylers: [{ color: "#242f3e" }] },
    { elementType: "labels.text.stroke", stylers: [{ color: "#242f3e" }] },
    { elementType: "labels.text.fill", stylers: [{ color: "#746855" }] },
    { featureType: "administrative.locality", elementType: "labels.text.fill", stylers: [{ color: "#d59563" }] },
    { featureType: "poi", elementType: "labels.text.fill", stylers: [{ color: "#d59563" }] },
    { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#263c3f" }] },
    { featureType: "poi.park", elementType: "labels.text.fill", stylers: [{ color: "#6b9a76" }] },
    { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] },
    { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#212a37" }] },
    { featureType: "road", elementType: "labels.text.fill", stylers: [{ color: "#9ca5b3" }] },
    { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#746855" }] },
    { featureType: "road.highway", elementType: "geometry.stroke", stylers: [{ color: "#1f2835" }] },
    { featureType: "road.highway", elementType: "labels.text.fill", stylers: [{ color: "#f3d19c" }] },
    { featureType: "transit", elementType: "geometry", stylers: [{ color: "#2f3948" }] },
    { featureType: "transit.station", elementType: "labels.text.fill", stylers: [{ color: "#d59563" }] },
    { featureType: "water", elementType: "geometry", stylers: [{ color: "#17263c" }] },
    { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#515c6d" }] },
    { featureType: "water", elementType: "labels.text.stroke", stylers: [{ color: "#17263c" }] },
];

function findIntersection(path1Coords, path2Coords) {
    if (!path1Coords || !path2Coords) return null;
    const threshold = 0.0005;

    for (let p1 of path1Coords) {
        for (let p2 of path2Coords) {
            const dist = Math.sqrt(Math.pow(p1.lat - p2.lat, 2) + Math.pow(p1.lng - p2.lng, 2));
            if (dist < threshold) {
                return p1;
            }
        }
    }
    return null;
}

const MapComponent = ({ isDispatch, citizenRoute, routeVersion, showPotholes, potholeFilter, searchedLocation, showTraffic, showTransit }) => {
    const [routes, setRoutes] = useState([]);
    const [alert, setAlert] = useState(null);
    const audioRef = useRef(null);
    const mapRef = useRef(null);

    // Holds all native google.maps.Polyline objects we've drawn for the citizen route
    const citizenPolylinesRef = useRef([]);

    const center = useMemo(() => ({ lat: 39.6837, lng: -75.7497 }), []);
    const options = useMemo(() => ({
        styles: darkMapStyle,
        disableDefaultUI: true,
        zoomControl: false,
    }), []);

    useEffect(() => {
        getRoutes().then(data => setRoutes(data));

        const ws = new WebSocket('ws://localhost:8000/ws');
        ws.onmessage = (event) => {
            const message = JSON.parse(event.data);
            if (message.type === 'new_route') {
                const newRoute = message.data;
                setRoutes(prev => [...prev, newRoute]);
                if (mapRef.current && newRoute.start_lat) {
                    mapRef.current.panTo({ lat: newRoute.start_lat, lng: newRoute.start_lng });
                }
            } else if (message.type === 'clear_routes') {
                setRoutes([]);
                setAlert(null);
            }
        };
        return () => ws.close();
    }, []);

    // Handle panning to searched location
    useEffect(() => {
        if (searchedLocation && mapRef.current) {
            mapRef.current.panTo({ lat: searchedLocation.lat, lng: searchedLocation.lng });
            mapRef.current.setZoom(15);
        }
    }, [searchedLocation]);

    // ─── IMPERATIVE POLYLINE MANAGEMENT ─────────────────────────────────────────
    // Draw citizen route lines natively to avoid @react-google-maps/api cleanup bugs.
    useEffect(() => {
        const map = mapRef.current;

        // Step 1: Always clear every previously drawn line, no matter what
        citizenPolylinesRef.current.forEach(line => line.setMap(null));
        citizenPolylinesRef.current = [];

        if (!map || !citizenRoute || !citizenRoute.routes || !window.google) return;

        // Step 2: Draw new lines
        citizenRoute.routes.forEach((route, idx) => {
            const isFastest = idx === 0;
            const path = route.overview_path.map(p => ({ lat: p.lat(), lng: p.lng() }));

            const line = new window.google.maps.Polyline({
                path,
                strokeColor: isFastest ? '#3b82f6' : '#64748b',
                strokeWeight: isFastest ? 7 : 5,
                strokeOpacity: isFastest ? 0.9 : 0.7,
                zIndex: isFastest ? 50 : 40,
                map,
            });

            citizenPolylinesRef.current.push(line);
        });

        // Step 3: Auto-fit bounds to the fastest route
        if (citizenRoute.routes.length > 0 && citizenRoute.routes[0].bounds) {
            map.fitBounds(citizenRoute.routes[0].bounds);
        }

        // Step 4: Cleanup when component unmounts or route changes
        return () => {
            citizenPolylinesRef.current.forEach(line => line.setMap(null));
            citizenPolylinesRef.current = [];
        };
        // routeVersion ensures this fires even if citizenRoute object ref doesn't change
    }, [citizenRoute, routeVersion]);

    const [intersectionPoint, setIntersectionPoint] = useState(null);

    useEffect(() => {
        if (isDispatch) return;

        let citizenPathCoords = null;
        if (citizenRoute && citizenRoute.routes && citizenRoute.routes.length > 0) {
            citizenPathCoords = citizenRoute.routes[0].overview_path.map(p => ({ lat: p.lat(), lng: p.lng() }));
        }

        if (!citizenPathCoords || citizenPathCoords.length === 0) {
            setIntersectionPoint(null);
            setAlert(null);
            return;
        }

        let foundIntersection = null;

        routes.forEach(route => {
            let emergencyPathCoords = [];
            try {
                const parsed = JSON.parse(route.route_polyline);
                if (Array.isArray(parsed)) {
                    emergencyPathCoords = parsed.map(p => ({ lat: p[0], lng: p[1] }));
                }
            } catch (e) {
                if (typeof route.route_polyline === 'string' && route.route_polyline !== "[]" && window.google && window.google.maps.geometry) {
                    try {
                        const decoded = window.google.maps.geometry.encoding.decodePath(route.route_polyline);
                        emergencyPathCoords = decoded.map(p => ({ lat: p.lat(), lng: p.lng() }));
                    } catch (err) { }
                }
            }

            const hit = findIntersection(citizenPathCoords, emergencyPathCoords);
            if (hit) {
                foundIntersection = hit;
            }
        });

        setIntersectionPoint(foundIntersection);

        if (foundIntersection) {
            setAlert("⚠️ EMERGENCY INTERSECTION DETECTED! YIELD!");
            if (audioRef.current) {
                audioRef.current.play().catch(e => console.log("Audio play failed", e));
            }
        } else {
            setAlert(null);
        }

    }, [routes, citizenRoute, isDispatch]);

    const citizenPathCoords = useMemo(() => {
        if (citizenRoute && citizenRoute.routes && citizenRoute.routes.length > 0) {
            return citizenRoute.routes[0].overview_path.map(p => ({ lat: p.lat(), lng: p.lng() }));
        }
        return null;
    }, [citizenRoute]);

    const onLoad = useCallback(map => (mapRef.current = map), []);

    return (
        <div className="map-container-wrapper" style={{ height: '100%', width: '100%', position: 'relative' }}>
            {alert && <div className="emergency-alert">{alert}</div>}
            <audio ref={audioRef} src="https://actions.google.com/sounds/v1/alarms/spaceship_alarm.ogg" />

            <GoogleMap
                mapContainerStyle={{ width: '100%', height: '100%', borderRadius: '20px' }}
                center={center}
                zoom={12}
                options={options}
                onLoad={onLoad}
            >
                {showTraffic && <TrafficLayer />}
                {showTransit && <TransitLayer />}

                {/* Route A/B Markers (React-managed, safe to keep in JSX) */}
                {citizenPathCoords && citizenPathCoords.length > 0 && (
                    <>
                        <Marker position={citizenPathCoords[0]} label="A" />
                        <Marker position={citizenPathCoords[citizenPathCoords.length - 1]} label="B" />
                    </>
                )}

                {searchedLocation && (
                    <Marker position={{ lat: searchedLocation.lat, lng: searchedLocation.lng }} label="📍" />
                )}

                {showPotholes && <PotholeLayer filter={potholeFilter} />}

                {routes.map(route => {
                    let emergencyPathCoords = [];
                    try {
                        const parsed = JSON.parse(route.route_polyline);
                        if (Array.isArray(parsed)) {
                            emergencyPathCoords = parsed.map(p => ({ lat: p[0], lng: p[1] }));
                        }
                    } catch (e) {
                        if (typeof route.route_polyline === 'string' && window.google && window.google.maps.geometry) {
                            try {
                                const decoded = window.google.maps.geometry.encoding.decodePath(route.route_polyline);
                                emergencyPathCoords = decoded.map(p => ({ lat: p.lat(), lng: p.lng() }));
                            } catch (err) { }
                        }
                    }

                    const isIntersecting = citizenPathCoords ? findIntersection(citizenPathCoords, emergencyPathCoords) : false;

                    if (!isDispatch && !isIntersecting) return null;

                    return (
                        <React.Fragment key={route.id}>
                            {isDispatch && (
                                <>
                                    <Marker position={{ lat: route.start_lat, lng: route.start_lng }} label="A" />
                                    <Marker position={{ lat: route.end_lat, lng: route.end_lng }} label="B" />
                                </>
                            )}

                            {emergencyPathCoords.length > 0 && (
                                <>
                                    <SafePolyline path={emergencyPathCoords} options={{ strokeColor: 'white', strokeWeight: 8 }} />
                                    <SafePolyline path={emergencyPathCoords} options={{ strokeColor: '#ff0000', strokeWeight: 5 }} />
                                </>
                            )}
                        </React.Fragment>
                    );
                })}
            </GoogleMap>
        </div>
    );
};

export default MapComponent;
