import { useEffect, useRef, useCallback, useState } from "react";
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { fetchSafetySignals, fetchIncidents } from '../api/safety';
import { reverseGeocode } from '../api/navigation';
import { ReportModal } from './ReportModal';
import { unwrapList } from '../utils/pagination';
import {
    createSignalPopupNode,
    createIncidentPopupNode,
    createLocationPopupNode,
} from '../utils/popupDom';
import {
    getSignalIcon,
    getIncidentIcon,
    gpsLocationIcon,
    originIcon,
    destIcon,
    draftPinIcon,
} from '../utils/mapIcons';
import { AlertTriangle, Crosshair, MapPin, Navigation, Shield, X } from "lucide-react";

const DEFAULT_CENTER = [13.9414, 121.6236];

export function Map({
    routeGeometry,
    onSetOrigin,
    onSetDestination,
    isTracking,
    destination,
    origin,
    onArrived,
    user,
}) {
    const mapContainerRef = useRef(null);
    const mapRef = useRef(null);
    const geoJsonLayerRef = useRef(null);
    const markersLayerRef = useRef(null);
    const signalMarkersRef = useRef(new globalThis.Map());
    const incidentMarkersRef = useRef(new globalThis.Map());
    const liveMarkerRef = useRef(null);
    const gpsMarkerRef = useRef(null);
    const gpsCircleRef = useRef(null);
    const draftMarkerRef = useRef(null);
    const destMarkerRef = useRef(null);
    const originMarkerRef = useRef(null);

    const [reportLocation, setReportLocation] = useState(null);
    const [selectedMapLocation, setSelectedMapLocation] = useState(null);
    const [reverseLookup, setReverseLookup] = useState({ key: null, label: '' });
    const [showFilters, setShowFilters] = useState(false);

    const selectedCoordKey = selectedMapLocation
        ? `${selectedMapLocation.lat.toFixed(6)},${selectedMapLocation.lng.toFixed(6)}`
        : null;
    const reverseLabel = selectedCoordKey && reverseLookup.key === selectedCoordKey
        ? reverseLookup.label
        : (selectedCoordKey ? 'Looking up street…' : '');

    const [filters, setFilters] = useState({
        signals: { CCTV: true, LIGHT: true, POLICE: true, MEDICAL: true },
        incidents: { LIGHTING: true, HAZARD: true, INCIDENT: true, ACCIDENT: true },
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
                [type]: !prev[category][type],
            },
        }));
    };

    const addOrUpdateIncidentMarker = useCallback((incident) => {
        if (!markersLayerRef.current || !incident) return;
        const activeFilters = filtersRef.current;
        if (!activeFilters.incidents[incident.incident_type]) return;

        const key = incident.id ?? `${incident.latitude}:${incident.longitude}:${incident.incident_type}`;
        const existing = incidentMarkersRef.current.get(key);
        if (existing) {
            markersLayerRef.current.removeLayer(existing);
            incidentMarkersRef.current.delete(key);
        }

        const lat = Number(incident.latitude);
        const lng = Number(incident.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

        const marker = L.marker([lat, lng], {
            icon: getIncidentIcon(incident.incident_type, incident.status),
        });
        marker.bindPopup(createIncidentPopupNode(incident), { className: 'lockad-popup' });
        markersLayerRef.current.addLayer(marker);
        incidentMarkersRef.current.set(key, marker);
    }, []);

    const loadSafetyData = useCallback(async (map) => {
        const bounds = map.getBounds();
        const params = {
            min_lat: bounds.getSouth().toFixed(6),
            max_lat: bounds.getNorth().toFixed(6),
            min_lng: bounds.getWest().toFixed(6),
            max_lng: bounds.getEast().toFixed(6),
        };

        try {
            const [signalPayload, incidentPayload] = await Promise.all([
                fetchSafetySignals(params),
                fetchIncidents(params),
            ]);

            if (!markersLayerRef.current) return;

            const signals = unwrapList(signalPayload);
            const incidents = unwrapList(incidentPayload);
            const activeFilters = filtersRef.current;

            markersLayerRef.current.clearLayers();
            signalMarkersRef.current.clear();
            incidentMarkersRef.current.clear();

            signals
                .filter(s => activeFilters.signals[s.signal_type])
                .forEach(signal => {
                    const lat = Number(signal.latitude);
                    const lng = Number(signal.longitude);
                    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
                    const marker = L.marker([lat, lng], {
                        icon: getSignalIcon(signal.signal_type),
                    });
                    marker.bindPopup(createSignalPopupNode(signal), { className: 'lockad-popup' });
                    markersLayerRef.current.addLayer(marker);
                    signalMarkersRef.current.set(signal.id ?? `${lat}:${lng}:${signal.signal_type}`, marker);
                });

            incidents.forEach(addOrUpdateIncidentMarker);
        } catch (err) {
            console.error("Failed to load safety data:", err);
        }
    }, [addOrUpdateIncidentMarker]);

    const triggerLocate = useCallback(() => {
        const map = mapRef.current;
        if (!map) return;
        map.locate({ setView: true, maxZoom: 16, enableHighAccuracy: true, timeout: 10000 });
    }, []);

    useEffect(() => {
        if (!mapContainerRef.current) return;

        const map = L.map(mapContainerRef.current, { zoomControl: false }).setView(DEFAULT_CENTER, 14);
        L.control.zoom({ position: 'bottomright' }).addTo(map);
        mapRef.current = map;

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; <a href="https://osm.org/copyright">OpenStreetMap</a> contributors',
        }).addTo(map);

        markersLayerRef.current = L.layerGroup().addTo(map);
        loadSafetyData(map);

        map.on('moveend', () => loadSafetyData(map));

        map.locate({ setView: false, maxZoom: 16, enableHighAccuracy: true, timeout: 10000 });
        map.on('locationfound', (e) => {
            if (map !== mapRef.current) return;
            const accuracyMeters = Number.isFinite(e.accuracy) ? e.accuracy : 0;

            if (gpsMarkerRef.current) {
                map.removeLayer(gpsMarkerRef.current);
                gpsMarkerRef.current = null;
            }
            if (gpsCircleRef.current) {
                map.removeLayer(gpsCircleRef.current);
                gpsCircleRef.current = null;
            }

            gpsMarkerRef.current = L.marker(e.latlng, {
                icon: gpsLocationIcon,
                zIndexOffset: 900,
            })
                .addTo(map)
                .bindPopup(createLocationPopupNode('You are here', accuracyMeters), { className: 'lockad-popup' });

            if (accuracyMeters > 0) {
                gpsCircleRef.current = L.circle(e.latlng, {
                    radius: accuracyMeters,
                    color: '#2563eb',
                    fillColor: '#3b82f6',
                    fillOpacity: 0.12,
                    weight: 1.5,
                }).addTo(map);
            }
        });

        map.on('click', (e) => {
            setSelectedMapLocation({
                lat: e.latlng.lat,
                lng: e.latlng.lng,
            });
        });

        return () => {
            if (mapRef.current) {
                mapRef.current.off();
                mapRef.current.remove();
                mapRef.current = null;
            }
            gpsMarkerRef.current = null;
            gpsCircleRef.current = null;
            draftMarkerRef.current = null;
            destMarkerRef.current = null;
            originMarkerRef.current = null;
            liveMarkerRef.current = null;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Manage draggable draft preview pin
    useEffect(() => {
        const map = mapRef.current;
        if (!map) return;

        if (!selectedMapLocation || isTracking) {
            if (draftMarkerRef.current) {
                map.removeLayer(draftMarkerRef.current);
                draftMarkerRef.current = null;
            }
            return;
        }

        const latlng = L.latLng(selectedMapLocation.lat, selectedMapLocation.lng);
        if (!draftMarkerRef.current) {
            const marker = L.marker(latlng, {
                icon: draftPinIcon,
                draggable: true,
                zIndexOffset: 1100,
            }).addTo(map);
            marker.on('dragend', () => {
                const pos = marker.getLatLng();
                setSelectedMapLocation({ lat: pos.lat, lng: pos.lng });
            });
            draftMarkerRef.current = marker;
        } else {
            draftMarkerRef.current.setLatLng(latlng);
        }
    }, [selectedMapLocation, isTracking]);

    // Reverse-geocode selected draft pin with cancellation
    useEffect(() => {
        if (!selectedMapLocation || !selectedCoordKey) {
            return undefined;
        }

        let cancelled = false;
        const targetKey = selectedCoordKey;

        reverseGeocode(selectedMapLocation.lat, selectedMapLocation.lng)
            .then((data) => {
                if (cancelled) return;
                setReverseLookup({
                    key: targetKey,
                    label: data?.display_name || 'Unnamed road or area',
                });
            })
            .catch(() => {
                if (cancelled) return;
                setReverseLookup({
                    key: targetKey,
                    label: 'Street lookup unavailable (using exact coordinates)',
                });
            });

        return () => {
            cancelled = true;
        };
    }, [selectedMapLocation, selectedCoordKey]);

    useEffect(() => {
        if (mapRef.current) {
            loadSafetyData(mapRef.current);
        }
    }, [filters, loadSafetyData]);

    useEffect(() => {
        const map = mapRef.current;
        if (!map) return;

        if (geoJsonLayerRef.current) {
            map.removeLayer(geoJsonLayerRef.current);
            geoJsonLayerRef.current = null;
        }

        if (routeGeometry && Object.keys(routeGeometry).length > 0) {
            const geoJsonLayer = L.geoJSON(routeGeometry, {
                style: {
                    color: '#14322b',
                    weight: 5,
                    opacity: 0.9,
                },
            }).addTo(map);

            geoJsonLayerRef.current = geoJsonLayer;

            const bounds = geoJsonLayer.getBounds();
            if (bounds.isValid() && !isTracking) {
                map.fitBounds(bounds, { padding: [56, 56] });
            }
        }
    }, [routeGeometry, isTracking]);

    useEffect(() => {
        const map = mapRef.current;
        if (!map) return;

        if (destination && Number.isFinite(destination.lat) && Number.isFinite(destination.lng)) {
            const latlng = L.latLng(destination.lat, destination.lng);
            if (!destMarkerRef.current) {
                destMarkerRef.current = L.marker(latlng, { icon: destIcon })
                    .addTo(map)
                    .bindPopup(createLocationPopupNode('Destination'), { className: 'lockad-popup' });
            } else {
                destMarkerRef.current.setLatLng(latlng);
            }
        } else if (destMarkerRef.current) {
            map.removeLayer(destMarkerRef.current);
            destMarkerRef.current = null;
        }
    }, [destination]);

    useEffect(() => {
        const map = mapRef.current;
        if (!map) return;

        if (origin && Number.isFinite(origin.lat) && Number.isFinite(origin.lng)) {
            const latlng = L.latLng(origin.lat, origin.lng);
            if (!originMarkerRef.current) {
                originMarkerRef.current = L.marker(latlng, { icon: originIcon })
                    .addTo(map)
                    .bindPopup(createLocationPopupNode('Origin'), { className: 'lockad-popup' });
            } else {
                originMarkerRef.current.setLatLng(latlng);
            }
        } else if (originMarkerRef.current) {
            map.removeLayer(originMarkerRef.current);
            originMarkerRef.current = null;
        }
    }, [origin]);

    useEffect(() => {
        let watchId;
        const map = mapRef.current;

        if (isTracking && map && navigator.geolocation) {
            watchId = navigator.geolocation.watchPosition(
                (position) => {
                    const { latitude, longitude } = position.coords;
                    const latlng = L.latLng(latitude, longitude);

                    if (!liveMarkerRef.current) {
                        liveMarkerRef.current = L.marker(latlng, {
                            icon: gpsLocationIcon,
                            zIndexOffset: 1000,
                        }).addTo(map);
                    } else {
                        liveMarkerRef.current.setLatLng(latlng);
                    }

                    map.panTo(latlng, { animate: true, duration: 0.8 });

                    if (destination && onArrived) {
                        const destLatLng = L.latLng(destination.lat, destination.lng);
                        if (map.distance(latlng, destLatLng) <= 20) {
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
                    timeout: 5000,
                },
            );
        } else if (liveMarkerRef.current && map) {
            map.removeLayer(liveMarkerRef.current);
            liveMarkerRef.current = null;
        }

        return () => {
            if (watchId !== undefined && navigator.geolocation) {
                navigator.geolocation.clearWatch(watchId);
            }
        };
    }, [isTracking, destination, onArrived]);

    // WebSocket for Real-Time Incidents (deduplicated by id, respects active filters, DOM-safe popups)
    useEffect(() => {
        const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${wsProtocol}//${window.location.host}/ws/incidents/`;

        let socket;
        try {
            socket = new WebSocket(wsUrl);
        } catch {
            return undefined;
        }

        socket.onmessage = (event) => {
            try {
                const payload = JSON.parse(event.data);
                if (payload?.type === 'incident_update' && payload.data) {
                    addOrUpdateIncidentMarker(payload.data);
                }
            } catch (err) {
                console.warn('Ignored malformed WebSocket message:', err);
            }
        };

        return () => {
            socket.close();
        };
    }, [addOrUpdateIncidentMarker]);

    return (
        <div className="w-full h-full relative">
            <div ref={mapContainerRef} className="w-full h-full rounded-none" />

            {/* Locate me control */}
            {!isTracking && (
                <button
                    type="button"
                    onClick={triggerLocate}
                    aria-label="Center map on my location"
                    className="absolute bottom-24 right-3 z-[850] grid h-10 w-10 place-items-center rounded-lg border border-border bg-card/95 text-primary shadow-sm transition hover:bg-secondary focus-visible:outline-2 focus-visible:outline-primary"
                >
                    <Crosshair className="h-4 w-4" aria-hidden="true" />
                </button>
            )}

            {/* Moderator filters */}
            {!isTracking && user?.is_staff && (
                <div className="absolute top-20 right-4 z-[850] flex flex-col items-end gap-2">
                    <button
                        type="button"
                        onClick={() => setShowFilters(!showFilters)}
                        className={`px-3 py-2 rounded-lg shadow-sm border transition flex items-center gap-2 font-semibold text-xs ${
                            showFilters
                                ? 'bg-primary text-primary-foreground border-primary'
                                : 'bg-card/95 text-foreground border-border hover:bg-secondary'
                        }`}
                    >
                        <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                        {showFilters ? 'Hide Filters' : 'Map Filters'}
                    </button>

                    {showFilters && (
                        <div className="lockad-slide-down bg-card/95 backdrop-blur-md p-4 rounded-xl shadow-lg border border-border w-60 max-h-[65vh] overflow-y-auto">
                            <h4 className="mt-0 mb-3 text-xs font-bold uppercase tracking-[0.12em] text-foreground flex items-center gap-2 border-b border-border pb-2">
                                <Shield className="w-3.5 h-3.5 text-accent" aria-hidden="true" /> Moderator Filters
                            </h4>

                            <div className="mb-3">
                                <strong className="text-[10px] font-mono font-bold text-muted-foreground uppercase tracking-wider">Infrastructure</strong>
                                <div className="flex flex-col gap-1 mt-1.5">
                                    {Object.keys(filters.signals).map(type => (
                                        <label key={type} className="flex items-center gap-2.5 text-xs font-medium text-foreground cursor-pointer hover:bg-muted px-1.5 py-1 rounded">
                                            <input
                                                type="checkbox"
                                                checked={filters.signals[type]}
                                                onChange={() => handleFilterChange('signals', type)}
                                                className="w-4 h-4 rounded border-input accent-primary"
                                            />
                                            {type}
                                        </label>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <strong className="text-[10px] font-mono font-bold text-muted-foreground uppercase tracking-wider">User Incidents</strong>
                                <div className="flex flex-col gap-1 mt-1.5">
                                    {Object.keys(filters.incidents).map(type => (
                                        <label key={type} className="flex items-center gap-2.5 text-xs font-medium text-foreground cursor-pointer hover:bg-muted px-1.5 py-1 rounded">
                                            <input
                                                type="checkbox"
                                                checked={filters.incidents[type]}
                                                onChange={() => handleFilterChange('incidents', type)}
                                                className="w-4 h-4 rounded border-input accent-primary"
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

            {/* Non-blocking draggable pin confirmation bar */}
            {selectedMapLocation && !reportLocation && !isTracking && (
                <div
                    role="region"
                    aria-label="Selected map pin"
                    className="lockad-slide-up absolute bottom-4 left-3 right-3 z-[920] mx-auto max-w-lg rounded-xl border border-border bg-card/98 p-3.5 shadow-lg backdrop-blur-md"
                >
                    <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 text-[10px] font-mono font-semibold uppercase tracking-[0.12em] text-accent">
                                <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                Drag pin to refine
                            </div>
                            <p className="mb-0 mt-1 truncate text-sm font-semibold text-foreground">
                                {reverseLabel || 'Pin placed'}
                            </p>
                            <p className="mb-0 mt-0.5 font-mono text-[11px] text-muted-foreground">
                                {selectedMapLocation.lat.toFixed(6)}, {selectedMapLocation.lng.toFixed(6)}
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => setSelectedMapLocation(null)}
                            aria-label="Remove preview pin"
                            className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground"
                        >
                            <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2">
                        <button
                            type="button"
                            onClick={() => {
                                setReportLocation(selectedMapLocation);
                                setSelectedMapLocation(null);
                            }}
                            className="flex items-center justify-center gap-1.5 rounded-lg bg-destructive px-2.5 py-2 text-xs font-semibold text-destructive-foreground transition hover:bg-red-800"
                        >
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            Report Here
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                if (onSetOrigin) onSetOrigin(selectedMapLocation);
                                setSelectedMapLocation(null);
                            }}
                            className="rounded-lg border border-border bg-secondary px-2.5 py-2 text-xs font-semibold text-secondary-foreground transition hover:bg-muted"
                        >
                            Set Origin
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                if (onSetDestination) onSetDestination(selectedMapLocation);
                                setSelectedMapLocation(null);
                            }}
                            className="flex items-center justify-center gap-1.5 rounded-lg bg-primary px-2.5 py-2 text-xs font-semibold text-primary-foreground transition hover:bg-[#1f473e]"
                        >
                            <Navigation className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            Set Dest
                        </button>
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
    );
}
