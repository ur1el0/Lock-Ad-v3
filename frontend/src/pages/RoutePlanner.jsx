import { useState, useEffect } from "react";
import { getRoutePreview, getSavedRoutes, createSavedRoute } from "../api/navigation";
import { getAiAdvisory, getWeather } from "../api/safety";
import { APIError } from "../api/client";
import { 
    Cloud, Sun, CloudRain, CloudLightning, Shield, 
    Star, MapPin, PersonStanding, AlertTriangle 
} from 'lucide-react';
import { useRoute } from "../context/useRoute";

export function RoutePlannerPage() {
    const { 
        originLat, setOriginLat, 
        originLng, setOriginLng, 
        destLat, setDestLat, 
        destLng, setDestLng,
        routeStats, setRouteStats,
        setRouteGeometry,
        aiAdvisory, setAiAdvisory
    } = useRoute();

    const [profile] = useState('foot-walking');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [locationLoading, setLocationLoading] = useState(false);
    
    const [savedRoutes, setSavedRoutes] = useState([]);
    const [savingRoute, setSavingRoute] = useState(false);
    const [weatherSnapshot, setWeatherSnapshot] = useState(null);
    const [fetchingAi, setFetchingAi] = useState(false);
    const originKey = originLat && originLng ? `${originLat},${originLng}` : null;
    const weather = weatherSnapshot?.originKey === originKey
        ? weatherSnapshot.data
        : null;

    useEffect(() => {
        let active = true;
        getSavedRoutes()
            .then(routes => {
                if (active) setSavedRoutes(routes);
            })
            .catch(err => console.error("Failed to fetch saved routes", err));
        return () => {
            active = false;
        };
    }, []);

    // Weather fetch based on origin (debounced and coordinate-validated)
    useEffect(() => {
        if (!originLat || !originLng) return;

        const parsedLat = Number(originLat);
        const parsedLng = Number(originLng);
        if (
            !Number.isFinite(parsedLat) ||
            !Number.isFinite(parsedLng) ||
            parsedLat < -90 || parsedLat > 90 ||
            parsedLng < -180 || parsedLng > 180
        ) {
            return;
        }

        let active = true;
        const requestedOriginKey = `${originLat},${originLng}`;
        const timer = setTimeout(() => {
            getWeather(parsedLat, parsedLng)
                .then(data => {
                    if (active) {
                        setWeatherSnapshot({ originKey: requestedOriginKey, data });
                    }
                })
                .catch(err => console.error("Failed to fetch weather", err));
        }, 400);

        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [originLat, originLng]);

    const handleUseCurrentLocation = () => {
        if (!navigator.geolocation) {
            setError("Location access isn’t available in this browser. Enter the starting coordinates instead.");
            return;
        }
        setLocationLoading(true);
        navigator.geolocation.getCurrentPosition(
            (position) => {
                setOriginLat(position.coords.latitude.toFixed(6));
                setOriginLng(position.coords.longitude.toFixed(6));
                setLocationLoading(false);
            },
            () => {
                setError("We couldn’t get your location. Check your browser’s location settings and try again.");
                setLocationLoading(false);
            }
        );
    };

    const handleSelectSavedRoute = (route) => {
        setOriginLat(route.origin_lat);
        setOriginLng(route.origin_lng);
        setDestLat(route.dest_lat);
        setDestLng(route.dest_lng);
    };

    const handleSaveRoute = async () => {
        const name = window.prompt("Enter a name for this route:");
        if (!name) return;
        
        setSavingRoute(true);
        try {
            const newRoute = await createSavedRoute({
                name,
                origin_lat: parseFloat(originLat),
                origin_lng: parseFloat(originLng),
                dest_lat: parseFloat(destLat),
                dest_lng: parseFloat(destLng)
            });
            setSavedRoutes([newRoute, ...savedRoutes]);
            alert("Route saved.");
        } catch (e) {
            console.error(e);
            alert("We couldn’t save this route. Try again.");
        } finally {
            setSavingRoute(false);
        }
    };

    async function handleFetchRoute(e) {
        if (e) e.preventDefault();
        setLoading(true);
        setError(null);
        setRouteStats(null);
        setRouteGeometry(null)
        setAiAdvisory(null);

        const origin = { lat: parseFloat(originLat), lng: parseFloat(originLng) };
        const destination = { lat: parseFloat(destLat), lng: parseFloat(destLng) };
        
        try {
            const data = await getRoutePreview(origin, destination, profile);
            setRouteGeometry(data.geometry)
            setRouteStats({
                distance: data.distance_meters,
                duration: data.duration_seconds,
                provider: data.provider,
                routeContext: data.route_context ?? null,
            });
        } catch (error) {
            if (error instanceof APIError) {
                setError(error.message);
            } else {
                setError('We couldn’t load a route preview. Check your connection and try again.');
            }
        } finally {
            setLoading(false);
        }
    }

    const requestAiAdvisory = async () => {
        if (!routeStats) return;
        if (!weather) {
            alert('Current weather data is not available for this starting point yet.');
            return;
        }
        setFetchingAi(true);
        setAiAdvisory(null);

        try {
            const result = await getAiAdvisory({
                distance_meters: routeStats.distance,
                duration_seconds: routeStats.duration,
            }, weather);
            setAiAdvisory(result);
        } catch (error) {
            console.error(error);
            alert("We couldn’t load the safety advisory. Try again in a moment.");
        } finally {
            setFetchingAi(false);
        }
    };

    const getWeatherIcon = (condition) => {
        if (!condition) return <Cloud className="w-5 h-5" />;
        const lower = condition.toLowerCase();
        if (lower.includes('rain')) return <CloudRain className="w-5 h-5 text-blue-500" />;
        if (lower.includes('thunder')) return <CloudLightning className="w-5 h-5 text-purple-500" />;
        if (lower.includes('clear') || lower.includes('sun')) return <Sun className="w-5 h-5 text-yellow-500" />;
        return <Cloud className="w-5 h-5 text-slate-400" />;
    };

    return (
        <div className="min-h-screen bg-background pb-24 pt-6 px-4">
            <title>Plan a Route | Lock-Ad</title>
            <div className="max-w-md mx-auto space-y-6">
                
                <header>
                    <h1 className="text-2xl font-black text-foreground m-0">Plan a route</h1>
                    <p className="text-sm text-muted-foreground mt-1">Enter starting and destination coordinates to preview a route and available safety advisories.</p>
                </header>

                {/* Weather Widget */}
                {weather && (
                    <div className="bg-card border border-border p-4 rounded-2xl flex items-center justify-between shadow-sm">
                        <div className="flex flex-col">
                            <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Current weather</span>
                            <span className="text-lg font-bold text-foreground capitalize mt-0.5">{weather.condition}</span>
                        </div>
                        <div className="flex items-center gap-3">
                            <span className="text-2xl font-black">{Math.round(weather.temperature)}°C</span>
                            <div className="p-2 bg-muted rounded-xl">
                                {getWeatherIcon(weather.condition)}
                            </div>
                        </div>
                    </div>
                )}

                {/* Main Route Form */}
                <form onSubmit={handleFetchRoute} className="bg-card border border-border p-5 rounded-3xl shadow-sm flex flex-col gap-5">
                    
                    {error && (
                        <div role="alert" className="bg-destructive/10 text-destructive text-sm font-bold p-3 rounded-xl flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4" aria-hidden="true" /> {error}
                        </div>
                    )}

                    <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between">
                            <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground ml-1">Starting point</label>
                            <button 
                                type="button" 
                                onClick={handleUseCurrentLocation}
                                className="text-xs font-bold text-primary hover:underline flex items-center gap-1"
                                disabled={locationLoading}
                            >
                                <MapPin className="w-3 h-3" aria-hidden="true" /> {locationLoading ? 'Finding location…' : 'Use my location'}
                            </button>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <input
                                type="text"
                                placeholder="Latitude"
                                aria-label="Starting point latitude"
                                value={originLat}
                                onChange={(e) => setOriginLat(e.target.value)}
                                required
                                className="bg-muted/50 border border-input rounded-xl px-3 py-2.5 text-sm font-medium focus:ring-2 focus:ring-primary/50 outline-none transition-all"
                            />
                            <input
                                type="text"
                                placeholder="Longitude"
                                aria-label="Starting point longitude"
                                value={originLng}
                                onChange={(e) => setOriginLng(e.target.value)}
                                required
                                className="bg-muted/50 border border-input rounded-xl px-3 py-2.5 text-sm font-medium focus:ring-2 focus:ring-primary/50 outline-none transition-all"
                            />
                        </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground ml-1">Destination</label>
                        <div className="grid grid-cols-2 gap-2">
                            <input
                                type="text"
                                placeholder="Latitude"
                                aria-label="Destination latitude"
                                value={destLat}
                                onChange={(e) => setDestLat(e.target.value)}
                                required
                                className="bg-muted/50 border border-input rounded-xl px-3 py-2.5 text-sm font-medium focus:ring-2 focus:ring-primary/50 outline-none transition-all"
                            />
                            <input
                                type="text"
                                placeholder="Longitude"
                                aria-label="Destination longitude"
                                value={destLng}
                                onChange={(e) => setDestLng(e.target.value)}
                                required
                                className="bg-muted/50 border border-input rounded-xl px-3 py-2.5 text-sm font-medium focus:ring-2 focus:ring-primary/50 outline-none transition-all"
                            />
                        </div>
                    </div>

                    <button 
                        type="submit" 
                        disabled={loading}
                        className="w-full bg-foreground text-background py-3.5 rounded-xl font-bold text-sm shadow-md hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-50"
                    >
                        {loading ? 'Calculating route…' : 'Preview route'}
                    </button>
                </form>

                {/* Saved Routes Section */}
                {savedRoutes.length > 0 && (
                    <div className="space-y-3">
                        <h3 className="text-sm font-bold text-foreground">Saved Routes</h3>
                        <div className="flex gap-2 overflow-x-auto pb-2">
                            {savedRoutes.map(route => (
                                <button
                                    key={route.id}
                                    onClick={() => handleSelectSavedRoute(route)}
                                    className="flex items-center gap-1.5 whitespace-nowrap px-4 py-2 bg-secondary text-secondary-foreground text-xs font-bold rounded-full hover:bg-secondary/80 transition-colors"
                                >
                                    <Star className="w-3.5 h-3.5" />
                                    {route.name}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* Route Preview Results */}
                {routeStats && (
                    <div className="bg-card border border-border rounded-3xl p-5 shadow-sm space-y-5">
                        <div className="flex items-center gap-2 text-primary font-bold">
                            <PersonStanding className="w-5 h-5" />
                            <span>Route Details</span>
                        </div>
                        
                        <div className="grid grid-cols-2 gap-3">
                            <div className="bg-muted/50 p-3 rounded-2xl flex flex-col items-center justify-center text-center">
                                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1">Distance</span>
                                <span className="text-lg font-black text-foreground tabular-nums">{(routeStats.distance / 1000).toFixed(2)} km</span>
                            </div>
                            <div className="bg-muted/50 p-3 rounded-2xl flex flex-col items-center justify-center text-center">
                                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1">Estimated time</span>
                                <span className="text-lg font-black text-foreground tabular-nums">
                                    {routeStats.duration != null ? `${Math.max(1, Math.round(routeStats.duration / 60))} min` : '—'}
                                </span>
                            </div>
                        </div>

                        <section aria-labelledby="route-context-title" className="space-y-2">
                            <h2 id="route-context-title" className="text-sm font-bold text-foreground m-0">Mapped route context</h2>
                            <p className="text-xs text-muted-foreground m-0">
                                {routeStats.routeContext?.coverage_note || 'Route context is unavailable for this preview.'}
                            </p>
                            {routeStats.routeContext?.signals?.length || routeStats.routeContext?.incident_reports?.length ? (
                                <ul className="space-y-2 pl-5 text-xs text-muted-foreground">
                                    {routeStats.routeContext.signals.map((signal) => (
                                        <li key={`${signal.signal_type}-${signal.source}`}>
                                            {signal.signal_type.toLowerCase()} mapped records: {signal.count} (source: {signal.source}; records updated through {new Date(signal.last_updated_at).toLocaleDateString()}).
                                        </li>
                                    ))}
                                    {routeStats.routeContext.incident_reports.map((report) => (
                                        <li key={report.incident_type}>
                                            Approved {report.incident_type.toLowerCase()} reports nearby: {report.count} (most recently reported {new Date(report.latest_reported_at).toLocaleDateString()}).
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <p className="text-xs text-muted-foreground m-0">
                                    No mapped signals or approved reports were found near this route. Map coverage may be incomplete.
                                </p>
                            )}
                        </section>

                        <div className="flex gap-2">
                            <button 
                                onClick={handleSaveRoute}
                                disabled={savingRoute}
                                className="flex-1 py-3 bg-secondary text-secondary-foreground text-xs font-bold rounded-xl hover:bg-secondary/80 transition-colors disabled:opacity-50"
                            >
                                {savingRoute ? 'Saving...' : 'Save Route'}
                            </button>
                            <button
                                type="button"
                                onClick={requestAiAdvisory}
                                disabled={fetchingAi}
                                className="flex-[2] flex items-center justify-center gap-2 py-3 bg-primary text-primary-foreground text-xs font-bold rounded-xl hover:bg-primary/90 transition-colors shadow-sm disabled:opacity-50"
                            >
                                <Shield className="w-4 h-4" aria-hidden="true" />
                                {fetchingAi ? 'Preparing...' : 'Get trip advisory'}
                            </button>
                        </div>

                        {/* AI Advisory Result */}
                        {aiAdvisory && (
                            <div className="mt-4 p-4 bg-muted border border-border rounded-2xl">
                                <div className="flex items-center gap-2 text-foreground font-bold text-sm mb-2">
                                    <Shield className="w-4 h-4 text-emerald-700" aria-hidden="true" /> Trip Advisory
                                </div>
                                <div className="text-sm text-foreground/90 whitespace-pre-line leading-relaxed">
                                    {aiAdvisory.advisory}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
