import React from 'react';
import CitizenRouteForm from './CitizenRouteForm';
import ChatWidget from './ChatWidget';

const DashboardRightPanel = ({ onRouteCalculated, showPotholes, setShowPotholes, onRouteRequest, onFilterPotholes, onTogglePotholes }) => {
    return (
        <div className="dashboard-info-section">
            {/* Widget 1: Map Controls / Directions */}
            <div className="widget direction-widget" style={{
                background: '#1c1c1e', // Dark grey Apple CarPlay style background
                borderRadius: '16px',
                padding: '16px 20px',
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'flex-start',
                gap: '16px',
                color: 'white',
                minHeight: '110px',
                boxShadow: '0 4px 12px rgba(0,0,0,0.4)',
                position: 'relative',
                overflow: 'hidden',
                fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'
            }}>
                {/* Thick turn arrow icon */}
                <div style={{ flexShrink: 0, marginTop: '4px' }}>
                    <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M9 20v-7a4 4 0 0 1 4-4h7" />
                        <polyline points="16 5 20 9 16 13" />
                    </svg>
                </div>

                {/* Text Block */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ fontSize: '2.4rem', fontWeight: '700', letterSpacing: '-0.5px', lineHeight: 1 }}>
                        Work
                    </div>
                    <div style={{ fontSize: '1.8rem', fontWeight: '600', letterSpacing: '-0.5px', lineHeight: 1.1, marginTop: '8px' }}>
                        Turn to
                    </div>
                    <div style={{ fontSize: '1.3rem', fontWeight: '500', color: '#a1a1aa', letterSpacing: '-0.2px', lineHeight: 1, marginTop: '2px' }}>
                        13 min own
                    </div>
                </div>
            </div>



            {/* Widget 2: Voice Chat / Chat Widget */}
            <div className="widget chat-widget-container" style={{ position: 'relative', minHeight: '400px', display: 'flex', flexDirection: 'column' }}>
                <ChatWidget
                    onRouteRequest={onRouteRequest}
                    onFilterPotholes={onFilterPotholes}
                    onTogglePotholes={onTogglePotholes}
                    inline={true} // new prop to tell ChatWidget not to render as a floating modal
                />
            </div>

            {/* Widget 3: Calendar / Events */}
            <div className="widget calendar-widget">
                <div className="calendar-icon-carplay">
                    <span className="cal-day">THU</span>
                    <span className="cal-date">31</span>
                </div>
                <div className="calendar-details-carplay">
                    <h3>2 Events</h3>
                    <p>Starting at 4:00 PM</p>
                </div>
            </div>
        </div >
    );
};

export default DashboardRightPanel;
