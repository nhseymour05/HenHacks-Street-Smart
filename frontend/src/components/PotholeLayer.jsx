import React, { useEffect, useState } from 'react';
import { Marker, InfoWindow } from '@react-google-maps/api';
import Papa from 'papaparse';

// Seed potholes near University of Delaware (Newark, DE)
const SEED_POTHOLES = [
    { lat: 39.6837, lng: -75.7497, address: 'Main St & University Ave, Newark, DE', status: 'OPEN' },
    { lat: 39.6851, lng: -75.7510, address: 'College Ave near Trabant, Newark, DE', status: 'OPEN' },
    { lat: 39.6820, lng: -75.7480, address: 'S College Ave, Newark, DE', status: 'OPEN' },
    { lat: 39.6865, lng: -75.7455, address: 'E Main St, Newark, DE', status: 'OPEN' },
    { lat: 39.6800, lng: -75.7530, address: 'W Main St near Rodney, Newark, DE', status: 'OPEN' },
    { lat: 39.6878, lng: -75.7520, address: 'Delaware Ave, Newark, DE', status: 'OPEN' },
    { lat: 39.6790, lng: -75.7460, address: 'New London Rd, Newark, DE', status: 'OPEN' },
    { lat: 39.6845, lng: -75.7390, address: 'Chapel St, Newark, DE', status: 'OPEN' },
    { lat: 39.6910, lng: -75.7500, address: 'Elkton Rd, Newark, DE', status: 'OPEN' },
    { lat: 39.6760, lng: -75.7560, address: 'Library Ave, Newark, DE', status: 'OPEN' },
];

const PotholeLayer = ({ filter }) => {
    const [csvPotholes, setCsvPotholes] = useState([]);
    const [selectedPothole, setSelectedPothole] = useState(null);

    useEffect(() => {
        const fetchPotholes = async () => {
            try {
                const response = await fetch('/County_Click_311_-_Motorola_20260211.csv');
                const reader = response.body.getReader();
                const result = await reader.read();
                const decoder = new TextDecoder('utf-8');
                const csv = decoder.decode(result.value);

                Papa.parse(csv, {
                    header: true,
                    complete: (results) => {
                        const filteredData = results.data.filter(item => {
                            const isOpen = item['Request Status']?.trim() === 'OPEN';
                            const isPothole = item['Request Name'] === 'Pothole Repair';
                            const hasCoords = item['Latitude'] && item['Longitude'];
                            return isOpen && isPothole && hasCoords;
                        }).map(item => ({
                            lat: parseFloat(item['Latitude']),
                            lng: parseFloat(item['Longitude']),
                            address: item['Street Address'] || 'Unknown',
                            status: item['Request Status'],
                        })).filter(p => !isNaN(p.lat) && !isNaN(p.lng));
                        setCsvPotholes(filteredData);
                    },
                    error: (error) => console.error('Error parsing CSV:', error)
                });
            } catch (error) {
                console.error('Error fetching CSV:', error);
            }
        };

        fetchPotholes();
    }, []);

    // Combine seed + CSV potholes
    const allPotholes = [...SEED_POTHOLES, ...csvPotholes];

    // 'ALL' or no filter shows everything; specific location filters by 5km radius around UDel center
    const visiblePotholes = (filter && filter !== 'ALL')
        ? allPotholes.filter(p => {
            const dLat = (39.6837 - p.lat) * Math.PI / 180;
            const dLng = (-75.7497 - p.lng) * Math.PI / 180;
            const a = Math.sin(dLat / 2) ** 2 +
                Math.cos(p.lat * Math.PI / 180) * Math.cos(39.6837 * Math.PI / 180) *
                Math.sin(dLng / 2) ** 2;
            return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) < 5000;
        })
        : allPotholes;

    return (
        <>
            {visiblePotholes.map((pothole, index) => (
                <Marker
                    key={`pothole-${index}`}
                    position={{ lat: pothole.lat, lng: pothole.lng }}
                    onClick={() => setSelectedPothole(pothole)}
                    icon={{
                        url: `data:image/svg+xml;utf-8,<svg width="24" height="24" xmlns="http://www.w3.org/2000/svg"><text x="0" y="20" font-size="20">🕳️</text></svg>`,
                        scaledSize: window.google ? new window.google.maps.Size(24, 24) : null
                    }}
                />
            ))}

            {selectedPothole && (
                <InfoWindow
                    position={{ lat: selectedPothole.lat, lng: selectedPothole.lng }}
                    onCloseClick={() => setSelectedPothole(null)}
                >
                    <div style={{ color: 'black' }}>
                        <strong>🕳️ Pothole Reported</strong><br />
                        Status: {selectedPothole.status}<br />
                        Address: {selectedPothole.address}
                    </div>
                </InfoWindow>
            )}
        </>
    );
};

export default PotholeLayer;
