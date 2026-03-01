import React, { useState, useEffect } from 'react';

const DashboardSidebar = ({ setView, view }) => {
    const [time, setTime] = useState(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));

    useEffect(() => {
        const timer = setInterval(() => setTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })), 60000);
        return () => clearInterval(timer);
    }, []);

    return (
        <div className="dashboard-sidebar">
            <div className="sidebar-top">
                <div className="time-display">{time}</div>
                <div className="status-icons">
                    <span className="signal-bars">
                        <div className="bar bar-1"></div>
                        <div className="bar bar-2"></div>
                        <div className="bar bar-3"></div>
                        <div className="bar bar-4 empty"></div>
                    </span>
                    <span className="network-type">5G</span>
                </div>
                <div className="status-dot"></div>
            </div>

            <div className="sidebar-apps">
                <div className={`app-icon ${view === 'citizen' ? 'active' : ''}`} onClick={() => setView('citizen')} title="Dashboard">
                    <img src="/icons/maps.png" alt="Maps" />
                </div>
                <div className={`app-icon ${view === 'dispatch' ? 'active' : ''}`} onClick={() => setView('dispatch')} title="Dispatch">
                    <img src="/icons/music.png" alt="Music" />
                </div>
                <div className={`app-icon ${view === 'camera' ? 'active' : ''}`} onClick={() => setView('camera')} title="Cameras">
                    <img src="/icons/calendar.png" alt="Calendar" />
                </div>
            </div>

            <div className="sidebar-bottom">
                <div className="app-drawer-btn">
                    <div className="dot"></div><div className="dot"></div><div className="dot"></div>
                    <div className="dot"></div><div className="dot"></div><div className="dot"></div>
                    <div className="dot"></div><div className="dot"></div><div className="dot"></div>
                </div>
            </div>
        </div>
    );
};

export default DashboardSidebar;
