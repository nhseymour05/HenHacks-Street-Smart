import React, { useState, useRef, useEffect } from 'react';
import { Autocomplete } from '@react-google-maps/api';

const AddressAutocomplete = ({ label, onSelect, initialValue = '' }) => {
    const [query, setQuery] = useState(initialValue);
    const autocompleteRef = useRef(null);

    useEffect(() => {
        setQuery(initialValue);
    }, [initialValue]);

    const onLoad = (autocomplete) => {
        autocompleteRef.current = autocomplete;
    };

    const onPlaceChanged = () => {
        if (autocompleteRef.current !== null) {
            const place = autocompleteRef.current.getPlace();

            if (place.geometry && place.geometry.location) {
                const lat = place.geometry.location.lat();
                const lng = place.geometry.location.lng();
                const name = place.formatted_address || place.name;

                setQuery(name);
                onSelect({ lat, lng, name });
            }
        }
    };

    // Note: The input styling matches index.css .citizen-view-inline-form input
    return (
        <div className="autocomplete-wrapper" style={{ position: 'relative', marginBottom: '15px' }}>
            <label style={{ display: 'block', marginBottom: '5px', fontSize: '0.9rem' }}>{label}</label>
            <Autocomplete onLoad={onLoad} onPlaceChanged={onPlaceChanged}>
                <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={`Search ${label}...`}
                />
            </Autocomplete>
        </div>
    );
};

export default AddressAutocomplete;
