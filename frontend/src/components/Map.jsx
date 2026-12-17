import { useEffect, useRef, useCallback, useState } from "react";
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'
import { fetchSafetySignals, fetchIncidents } from '../api/safety'
import { ReportModal } from './ReportModal'
import {
    createIncidentPopup,
    createSafetySignalPopup,
    MAP_DATA_COVERAGE_NOTICE,
} from './mapPopups'
import { Shield } from "lucide-react";

delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({
    iconRetinaUrl: markerIcon2x,
    iconUrl: markerIcon,
    shadowUrl: markerShadow,
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    popupAnchor: [1, -34],
    shadowSize: [41, 41]
})

const liveLocationIcon = L.divIcon({
    className: 'live-location-icon',
    html: `<div style="width: 16px; height: 16px; background-color: #3b82f6; border: 3px solid white; border-radius: 50%; box-shadow: 0 0 10px rgba(59, 130, 246, 0.8); animation: pulse 2s infinite;"></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8]
});

const destIcon = L.divIcon({
    className: 'custom-dest-icon bg-transparent border-none',
    html: `<div style="width: 20px; height: 20px; background-color: #ef4444; border: 3px solid white; border-radius: 50%; box-shadow: 0 4px 6px rgba(0,0,0,0.3);"></div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10]
})

const originIcon = L.divIcon({
    className: 'custom-origin-icon bg-transparent border-none',
    html: `<div style="width: 20px; height: 20px; background-color: #10b981; border: 3px solid white; border-radius: 50%; box-shadow: 0 4px 6px rgba(0,0,0,0.3);"></div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10]
});

export function Map({ routeGeometry, onSetDestination, isTracking, destination, origin, onArrived, user }) {
    const mapContainerRef = useRef(null)
    const mapRef = useRef(null)
    const geoJsonLayerRef = useRef(null)
    const markersLayerRef = useRef(null)
    const liveMarkerRef = useRef(null)
    const destMarkerRef = useRef(null)
    const originMarkerRef = useRef(null)
    const loadRequestIdRef = useRef(0)

    // Modal state
    const [reportLocation, setReportLocation] = useState(null)
    const [selectedMapLocation, setSelectedMapLocation] = useState(null)
    const [showFilters, setShowFilters] = useState(false)

    // Internal Filters state
    const [filters, setFilters] = useState({
        signals: { CCTV: true, LIGHT: true, POLICE: true, MEDICAL: true },
        incidents: { LIGHTING: true, HAZARD: true, INCIDENT: true, ACCIDENT: true }
    });

    const filtersRef = useRef(filters);
    useEffect(() => {
        filtersRef.current = filters;
    }, [filters]);

    const handleFilterChange = (category, type) => {
        setFilters(prev => ({
            ...prev,
            [category]: {
                ...prev[category],
                [type]: !prev[category][type]
            }
        }));
    };

    const loadSafetyData = useCallback(async (map) => {
        const requestId = ++loadRequestIdRef.current;
        const bounds = map.getBounds();
        const params = {
            min_lat: bounds.getSouth(),
            max_lat: bounds.getNorth(),
            min_lng: bounds.getWest(),
            max_lng: bounds.getEast()
        };

        try {
            const [signals, incidents] = await Promise.all([
                fetchSafetySignals(params),
                fetchIncidents(params)
            ]);

            if (requestId !== loadRequestIdRef.current || !markersLayerRef.current) {
                return;
            }

            markersLayerRef.current.clearLayers();
            const activeFilters = filtersRef.current;

            signals
                .filter(s => activeFilters.signals[s.signal_type])
                .forEach(signal => {
                    const marker = L.marker([signal.latitude, signal.longitude]);
                    marker.bindPopup(createSafetySignalPopup(signal));
                    markersLayerRef.current.addLayer(marker);
                });

            incidents
                .filter(i => activeFilters.incidents[i.incident_type])
                .forEach(incident => {
                    const marker = L.marker([incident.latitude, incident.longitude]);
                    marker.bindPopup(createIncidentPopup(incident));
                    markersLayerRef.current.addLayer(marker);
                });
        } catch (err) {
            console.error("Failed to load safety data:", err);
        }
    }, []); 

    useEffect(() => {
        if (!mapContainerRef.current) return
        let moveEndTimer = null
        
        const map = L.map(mapContainerRef.current, { zoomControl: false }).setView([13.9414, 121.6236], 14)
        L.control.zoom({ position: 'bottomright' }).addTo(map)
        mapRef.current = map

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; <a href="https://osm.org/copyright">OpenStreetMap</a> contributors',
        }).addTo(map)

        // Initialize LayerGroup for safety markers
        markersLayerRef.current = L.layerGroup().addTo(map);

        // Fetch initial data
        loadSafetyData(map);

        // Fetch data on map move (debounced)
        map.on('moveend', () => {
            if (moveEndTimer) clearTimeout(moveEndTimer);
            moveEndTimer = setTimeout(() => {
                if (mapRef.current === map) {
                    loadSafetyData(map);
                }
            }, 300);
        });

        // Locate current user and drop a marker
        map.locate({ setView: false, maxZoom: 16 });
        map.on('locationfound', (e) => {
            if (map !== mapRef.current) return;
            const radius = e.accuracy / 2;
            L.marker(e.latlng).addTo(map)
                .bindPopup(`You are here! (Within ${Math.round(radius)} meters)`).openPopup();
            L.circle(e.latlng, radius).addTo(map);
        });

        // Click listener for setting destination or reporting hazard
        map.on('click', (e) => {
            setSelectedMapLocation(e.latlng)
        });

        return () => {
            if (moveEndTimer) clearTimeout(moveEndTimer);
            loadRequestIdRef.current += 1;
            if(mapRef.current) {
                mapRef.current.off('moveend');
                mapRef.current.off('click');
                mapRef.current.remove()
                mapRef.current = null
            }
            markersLayerRef.current = null;
            geoJsonLayerRef.current = null;
            destMarkerRef.current = null;
            originMarkerRef.current = null;
            liveMarkerRef.current = null;
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    useEffect(() => {
        if (mapRef.current) {
            loadSafetyData(mapRef.current);
        }
    }, [filters, loadSafetyData]);

    useEffect(() => {
        const map = mapRef.current
        if(!map) return

        if (geoJsonLayerRef.current) {
            map.removeLayer(geoJsonLayerRef.current)
            geoJsonLayerRef.current = null
        }

        if (routeGeometry && Object.keys(routeGeometry).length > 0) {
            const geoJsonLayer = L.geoJSON(routeGeometry, {
                style: {
                    color: '#2563eb',
                    weight: 6,
                    opacity: 0.8
                }
            }).addTo(map)
            
            geoJsonLayerRef.current = geoJsonLayer    
            
            const bounds = geoJsonLayer.getBounds()
            if(bounds.isValid() && !isTracking) {
                map.fitBounds(bounds, { padding: [50, 50] })
            }
        }
    },[routeGeometry, isTracking])

    useEffect(() => {
        const map = mapRef.current;
        if (!map) return;

        if (destination && !isNaN(destination.lat) && !isNaN(destination.lng)) {
            const latlng = L.latLng(destination.lat, destination.lng);
            if (!destMarkerRef.current) {
                // Add a destination marker using our custom red icon
                destMarkerRef.current = L.marker(latlng, { icon: destIcon }).addTo(map).bindPopup("Destination");
            } else {
                destMarkerRef.current.setLatLng(latlng);
            }
        } else {
            if (destMarkerRef.current) {
                map.removeLayer(destMarkerRef.current);
                destMarkerRef.current = null;
            }
        }
    }, [destination]);

    useEffect(() => {
        const map = mapRef.current;
        if (!map) return;

        if (origin && !isNaN(origin.lat) && !isNaN(origin.lng)) {
            const latlng = L.latLng(origin.lat, origin.lng);
            if (!originMarkerRef.current) {
                // Add an origin marker using custom green icon
                originMarkerRef.current = L.marker(latlng, { icon: originIcon }).addTo(map).bindPopup("Origin");
            } else {
                originMarkerRef.current.setLatLng(latlng);
            }
        } else {
            if (originMarkerRef.current) {
                map.removeLayer(originMarkerRef.current);
                originMarkerRef.current = null;
            }
        }
    }, [origin]);

    useEffect(() => {
        let watchId;
        const map = mapRef.current;

        if (isTracking && map) {
            watchId = navigator.geolocation.watchPosition(
                (position) => {
                    const { latitude, longitude } = position.coords;
                    const latlng = L.latLng(latitude, longitude);

                    if (!liveMarkerRef.current) {
                        liveMarkerRef.current = L.marker(latlng, { icon: liveLocationIcon, zIndexOffset: 1000 }).addTo(map);
                    } else {
                        liveMarkerRef.current.setLatLng(latlng);
                    }

                    map.panTo(latlng, { animate: true, duration: 1.0 });

                    if (destination && onArrived) {
                        const destLatLng = L.latLng(destination.lat, destination.lng);
                        const distance = map.distance(latlng, destLatLng);
                        
                        if (distance <= 20) {
                            onArrived();
                        }
                    }
                },
                (error) => {
                    console.error("Error watching position:", error);
                },
                {
                    enableHighAccuracy: true,
                    maximumAge: 0,
                    timeout: 5000
                }
            );
        } else {
            if (liveMarkerRef.current && map) {
                map.removeLayer(liveMarkerRef.current);
                liveMarkerRef.current = null;
            }
        }

        return () => {
            if (watchId !== undefined) {
                navigator.geolocation.clearWatch(watchId);
            }
        };
    }, [isTracking, destination, onArrived]);

    // WebSocket for Real-Time Incidents (with exponential-backoff reconnect)
    useEffect(() => {
        let isDisposed = false
        let socket = null
        let reconnectTimer = null
        let reconnectAttempts = 0

        const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
        const wsUrl = `${wsProtocol}//${window.location.host}/ws/incidents/`

        function connect() {
            if (isDisposed) return
            socket = new WebSocket(wsUrl)

            socket.onopen = () => {
                reconnectAttempts = 0
            }

            socket.onmessage = (event) => {
                let data
                try {
                    data = JSON.parse(event.data)
                } catch {
                    return
                }
                if (data?.type !== 'incident_update' || !data.data) return

                const newIncident = data.data
                const lat = Number(newIncident.latitude)
                const lng = Number(newIncident.longitude)
                if (
                    !Number.isFinite(lat) ||
                    !Number.isFinite(lng) ||
                    lat < -90 || lat > 90 ||
                    lng < -180 || lng > 180
                ) {
                    return
                }

                const activeIncidentFilters = filtersRef.current?.incidents
                if (
                    activeIncidentFilters &&
                    newIncident.incident_type in activeIncidentFilters &&
                    !activeIncidentFilters[newIncident.incident_type]
                ) {
                    return
                }

                if (markersLayerRef.current) {
                    const marker = L.marker([lat, lng])
                    marker.bindPopup(createIncidentPopup(newIncident))
                    markersLayerRef.current.addLayer(marker)
                }
            }

            socket.onerror = () => {
                socket?.close()
            }

            socket.onclose = (event) => {
                if (isDisposed || event.code === 4401) return
                const delayMs = Math.min(30_000, 1000 * (2 ** reconnectAttempts))
                reconnectAttempts += 1
                reconnectTimer = setTimeout(connect, delayMs)
            }
        }

        connect()

        return () => {
            isDisposed = true
            if (reconnectTimer) clearTimeout(reconnectTimer)
            socket?.close()
        }
    }, [])

    return (
        <div className="w-full h-full relative">
            <style>
                {`
                @keyframes pulse {
                    0% { box-shadow: 0 0 0 0 rgba(59, 130, 246, 0.7); }
                    70% { box-shadow: 0 0 0 10px rgba(59, 130, 246, 0); }
                    100% { box-shadow: 0 0 0 0 rgba(59, 130, 246, 0); }
                }
                `}
            </style>
            <div className="w-full h-full relative isolate z-0">
                <div
                    ref={mapContainerRef}
                    className="w-full h-full rounded-none"
                />
            </div>

            <aside
                aria-labelledby="map-data-limits-title"
                className="absolute bottom-4 left-4 z-10 w-[calc(100%-5.5rem)] max-w-sm rounded-xl border border-border bg-background/95 p-3 text-foreground shadow-lg backdrop-blur-sm"
            >
                <h2 id="map-data-limits-title" className="mb-1 text-xs font-bold">
                    Map data limitations
                </h2>
                <p className="m-0 text-xs leading-relaxed">
                    {MAP_DATA_COVERAGE_NOTICE}
                </p>
            </aside>

            {/* ONLY ADMINS SEE FILTERS */}
            {!isTracking && user?.is_staff && (
                <div className="absolute top-20 right-4 z-20 flex flex-col items-end gap-3">
                    {/* Toggle Button */}
                    <button 
                        type="button"
                        aria-expanded={showFilters}
                        onClick={() => setShowFilters(!showFilters)}
                        className={`p-3 rounded-xl shadow-lg border transition-colors flex items-center gap-2 font-bold text-sm ${showFilters ? 'bg-primary text-primary-foreground border-primary' : 'bg-background text-foreground border-border hover:bg-muted'}`}
                    >
                        <Shield className="w-4 h-4" aria-hidden="true" />
                        {showFilters ? 'Hide Filters' : 'Map Filters'}
                    </button>

                    {/* Filter Panel (Only shown if showFilters is true) */}
                    {showFilters && (
                        <div className="bg-background/95 backdrop-blur-xl p-4 rounded-xl shadow-xl border border-border w-64 max-h-[65vh] overflow-y-auto">
                            <h4 className="mt-0 mb-3 text-sm font-bold text-foreground flex items-center gap-2 border-b border-border pb-2">
                                <Shield className="w-4 h-4 text-destructive" /> Moderator Filters
                            </h4>
                            
                            <div className="mb-4">
                                <strong className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Infrastructure</strong>
                                <div className="flex flex-col gap-2 mt-2">
                                    {Object.keys(filters.signals).map(type => (
                                        <label key={type} className="flex items-center gap-3 text-xs font-semibold text-foreground cursor-pointer hover:bg-muted p-1.5 rounded-md transition-colors">
                                            <input 
                                                type="checkbox" 
                                                checked={filters.signals[type]} 
                                                onChange={() => handleFilterChange('signals', type)}
                                                className="w-4 h-4 rounded border-input text-primary focus:ring-primary accent-primary"
                                            />
                                            {type}
                                        </label>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <strong className="text-xs font-bold text-muted-foreground uppercase tracking-wider">User Incidents</strong>
                                <div className="flex flex-col gap-2 mt-2">
                                    {Object.keys(filters.incidents).map(type => (
                                        <label key={type} className="flex items-center gap-3 text-xs font-semibold text-foreground cursor-pointer hover:bg-muted p-1.5 rounded-md transition-colors">
                                            <input 
                                                type="checkbox" 
                                                checked={filters.incidents[type]} 
                                                onChange={() => handleFilterChange('incidents', type)}
                                                className="w-4 h-4 rounded border-input text-primary focus:ring-primary accent-primary"
                                            />
                                            {type}
                                        </label>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {selectedMapLocation && !reportLocation && !isTracking && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="map-action-title"
                    className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex justify-center items-center p-4"
                >
                    <div className="bg-background p-6 rounded-2xl w-[320px] max-w-[calc(100vw-2rem)] shadow-2xl border border-border flex flex-col gap-4">
                        <div>
                            <h3 id="map-action-title" className="m-0 text-lg font-bold text-foreground">Map Action</h3>
                            <p className="m-0 text-xs font-mono text-muted-foreground mt-1">
                                {selectedMapLocation.lat.toFixed(4)}, {selectedMapLocation.lng.toFixed(4)}
                            </p>
                        </div>
                        
                        <div className="flex flex-col gap-2 mt-2">
                            <button 
                                onClick={() => {
                                    if (onSetDestination) onSetDestination(selectedMapLocation);
                                    setSelectedMapLocation(null);
                                }} 
                                className="w-full py-2.5 bg-primary text-primary-foreground font-bold rounded-xl shadow-md hover:bg-primary/90 transition-colors"
                            >
                                Set as Destination
                            </button>
                            
                            <button 
                                onClick={() => {
                                    setReportLocation(selectedMapLocation);
                                    setSelectedMapLocation(null);
                                }} 
                                className="w-full py-2.5 bg-destructive text-destructive-foreground font-bold rounded-xl shadow-md hover:bg-destructive/90 transition-colors"
                            >
                                Report Hazard Here
                            </button>

                            <button 
                                onClick={() => setSelectedMapLocation(null)} 
                                className="w-full py-2.5 mt-2 bg-secondary text-secondary-foreground font-bold rounded-xl hover:bg-secondary/80 transition-colors"
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {reportLocation && (
                <ReportModal
                    lat={reportLocation.lat}
                    lng={reportLocation.lng}
                    onClose={() => setReportLocation(null)}
                    onSuccess={() => {
                        setReportLocation(null);
                        if (mapRef.current) {
                            loadSafetyData(mapRef.current);
                        }
                    }}
                />
            )}
        </div>
    )
}
