import React, { useState } from 'react';
import { useJsApiLoader } from '@react-google-maps/api';
import MapComponent from './components/MapComponent';
import DispatchForm from './components/DispatchForm';
import CitizenRouteForm from './components/CitizenRouteForm';
import ChatWidget from './components/ChatWidget';
import DashboardSidebar from './components/DashboardSidebar';
import DashboardRightPanel from './components/DashboardRightPanel';
import MapSearchOverlay from './components/MapSearchOverlay';
import './App.css';

const libraries = ['places'];

function App() {
  const { isLoaded, loadError } = useJsApiLoader({
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY,
    libraries: libraries
  });

  const [view, setView] = useState('citizen'); // 'citizen', 'dispatch', 'camera'
  const [citizenRoute, setCitizenRoute] = useState(null);
  const [routeVersion, setRouteVersion] = useState(0); // Increments on every new route to force SafePolyline remount
  const [showPotholes, setShowPotholes] = useState(false);
  const [searchedLocation, setSearchedLocation] = useState(null); // From search overlay
  const [showTraffic, setShowTraffic] = useState(false);
  const [showTransit, setShowTransit] = useState(false);

  const [potholeFilter, setPotholeFilter] = useState('ALL');
  const [autoRouteData, setAutoRouteData] = useState(null);

  // Wrapper to ensure routeVersion increments whenever a real route arrives
  const handleRouteCalculated = (result) => {
    setCitizenRoute(result);
    if (result) setRouteVersion(v => v + 1);
  };

  // Auto-route from Chatbot
  const handleAutoRoute = async (startLoc, endLoc) => {
    const destinationName = endLoc || startLoc; // Fallback
    const startName = endLoc ? startLoc : null;

    try {
      if (!window.google) return false;
      const geocoder = new window.google.maps.Geocoder();

      const geocode = (address) => new Promise((resolve, reject) => {
        geocoder.geocode({ address }, (results, status) => {
          if (status === 'OK' && results[0]) {
            resolve({
              lat: results[0].geometry.location.lat(),
              lng: results[0].geometry.location.lng(),
              name: results[0].formatted_address
            });
          } else {
            reject(status);
          }
        });
      });

      // 1. Get Destination Coords
      const endObj = await geocode(destinationName);

      // 2. Get Start Coords
      let startObj = {
        lat: 39.6837,
        lng: -75.7497,
        name: "University of Delaware, Newark, DE"
      };

      if (startName && startName !== 'Current Location') {
        try {
          startObj = await geocode(startName);
        } catch (e) { console.warn("Start loc geocode failed", e); }
      }

      // Pass data to form to handle the actual routing
      setAutoRouteData({
        start: startObj,
        end: endObj,
        ts: Date.now() // Force update even if locations are identical
      });
      setView('citizen');
      return true;

    } catch (e) {
      console.error("Auto-route geocoding failed", e);
    }
    return false;
  };


  if (loadError) return <div style={{ color: 'white', padding: '20px' }}>Error loading Google Maps</div>;
  if (!isLoaded) return <div style={{ color: 'white', padding: '20px' }}>Loading Maps Dashboard...</div>;

  return (
    <div className="app-container">
      <DashboardSidebar view={view} setView={setView} />

      <main className="dashboard-main">
        {view === 'citizen' ? (
          <>
            <div className="dashboard-map-section" style={{ position: 'relative' }}>
              <MapSearchOverlay
                onPlaceSelected={setSearchedLocation}
                onRouteCalculated={handleRouteCalculated}
                showTraffic={showTraffic}
                onToggleTraffic={() => setShowTraffic(!showTraffic)}
                showTransit={showTransit}
                onToggleTransit={() => setShowTransit(!showTransit)}
              />
              <MapComponent
                isDispatch={false}
                citizenRoute={citizenRoute}
                routeVersion={routeVersion}
                showPotholes={showPotholes}
                potholeFilter={potholeFilter}
                searchedLocation={searchedLocation}
                showTraffic={showTraffic}
                showTransit={showTransit}
              />
            </div>
            <DashboardRightPanel
              onRouteCalculated={setCitizenRoute}
              showPotholes={showPotholes}
              setShowPotholes={setShowPotholes}
              onRouteRequest={handleAutoRoute}
              onFilterPotholes={setPotholeFilter}
              onTogglePotholes={setShowPotholes}
            />
          </>
        ) : ( // This will now be the 'dispatch' view
          <div className="dashboard-map-section" style={{ flex: 1 }}>
            <div className="dispatch-form" style={{ position: 'absolute', zIndex: 1000, margin: '20px' }}>
              <DispatchForm />
            </div>
            <MapComponent isDispatch={true} showPotholes={showPotholes} potholeFilter={potholeFilter} />
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
