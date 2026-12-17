import { useState, useEffect } from "react";
import { getRoutePreview, getSavedRoutes, createSavedRoute } from "../api/navigation";
import { getAiAdvisory, getWeather } from "../api/safety";
import { APIError } from "../api/client";
import {
    Cloud, Sun, CloudRain, CloudLightning, Shield,
    Star, MapPin, PersonStanding, AlertTriangle, CheckCircle2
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
    const [statusMessage, setStatusMessage] = useState(null);
    const [locationLoading, setLocationLoading] = useState(false);

    const [savedRoutes, setSavedRoutes] = useState([]);
    const [showSaveForm, setShowSaveForm] = useState(false);
    const [routeName, setRouteName] = useState('');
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
        setOriginLat(String(route.origin_lat));
        setOriginLng(String(route.origin_lng));
        setDestLat(String(route.dest_lat));
        setDestLng(String(route.dest_lng));
    };

    const handleSaveRoute = async (e) => {
        e.preventDefault();
        const trimmedName = routeName.trim();
        if (!trimmedName) return;

        setSavingRoute(true);
        setError(null);
        setStatusMessage(null);
        try {
            const newRoute = await createSavedRoute({
                name: trimmedName,
                origin_lat: parseFloat(originLat),
                origin_lng: parseFloat(originLng),
                dest_lat: parseFloat(destLat),
                dest_lng: parseFloat(destLng)
            });
            setSavedRoutes([newRoute, ...savedRoutes]);
            setRouteName('');
            setShowSaveForm(false);
            setStatusMessage(`Saved route "${trimmedName}".`);
        } catch (err) {
            console.error(err);
            setError(err instanceof APIError
                ? err.message
                : "We couldn’t save this route. Try again.");
        } finally {
            setSavingRoute(false);
        }
    };

    async function handleFetchRoute(e) {
        if (e) e.preventDefault();
        setLoading(true);
        setError(null);
        setStatusMessage(null);
        setRouteStats(null);
        setRouteGeometry(null);
        setAiAdvisory(null);

        const origin = { lat: parseFloat(originLat), lng: parseFloat(originLng) };
        const destination = { lat: parseFloat(destLat), lng: parseFloat(destLng) };

        try {
            const data = await getRoutePreview(origin, destination, profile);
            setRouteGeometry(data.geometry);
            setRouteStats({
                distance: data.distance_meters,
                duration: data.duration_seconds,
                provider: data.provider,
                routeContext: data.route_context ?? null,
            });
        } catch (err) {
            if (err instanceof APIError) {
                setError(err.message);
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
            setError('Current weather data is not available for this starting point yet.');
            return;
        }
        setFetchingAi(true);
        setError(null);
        setAiAdvisory(null);

        try {
            const result = await getAiAdvisory({
                distance_meters: routeStats.distance,
                duration_seconds: routeStats.duration,
            }, weather);
            setAiAdvisory(result);
        } catch (err) {
            console.error(err);
            setError(err instanceof APIError
                ? err.message
                : "We couldn’t load the safety advisory. Try again in a moment.");
        } finally {
            setFetchingAi(false);
        }
    };

    const getWeatherIcon = (condition) => {
        if (!condition) return <Cloud className="w-5 h-5" aria-hidden="true" />;
        const lower = condition.toLowerCase();
        if (lower.includes('rain')) return <CloudRain className="w-5 h-5 text-blue-600" aria-hidden="true" />;
        if (lower.includes('thunder')) return <CloudLightning className="w-5 h-5 text-purple-600" aria-hidden="true" />;
        if (lower.includes('clear') || lower.includes('sun')) return <Sun className="w-5 h-5 text-amber-600" aria-hidden="true" />;
        return <Cloud className="w-5 h-5 text-slate-500" aria-hidden="true" />;
    };

    return (
        <main className="min-h-screen bg-background pb-24 pt-6 px-4">
            <title>Plan a Route | Lock-Ad</title>
            <div className="max-w-md mx-auto space-y-6">
                <header>
                    <h1 className="text-2xl font-black text-foreground m-0">Plan a route</h1>
                    <p className="text-sm text-muted-foreground mt-1">Enter starting and destination coordinates to preview a route and available safety advisories.</p>
                </header>

                {weather && (
                    <div className="bg-card border border-border p-4 rounded-2xl flex items-center justify-between shadow-sm">
                        <div className="flex flex-col">
                            <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Current weather</span>
                            <span className="text-lg font-bold text-foreground capitalize mt-0.5">{weather.condition}</span>
                        </div>
                        <div className="flex items-center gap-3">
                            <span className="text-2xl font-black tabular-nums">{Math.round(weather.temperature)}°C</span>
                            <div className="p-2 bg-muted rounded-xl">
                                {getWeatherIcon(weather.condition)}
                            </div>
                        </div>
                    </div>
                )}

                <form onSubmit={handleFetchRoute} className="bg-card border border-border p-5 rounded-3xl shadow-sm flex flex-col gap-5">
                    {error && (
                        <div role="alert" className="bg-destructive/10 text-destructive text-sm font-bold p-3 rounded-xl flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" /> {error}
                        </div>
                    )}

                    {statusMessage && (
                        <div role="status" className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold p-3 rounded-xl flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" /> {statusMessage}
                        </div>
                    )}

                    <fieldset className="flex flex-col gap-1.5 border-0 p-0 m-0">
                        <div className="flex items-center justify-between">
                            <legend className="text-xs font-bold uppercase tracking-wider text-muted-foreground ml-1 p-0">Starting point</legend>
                            <button
                                type="button"
                                onClick={handleUseCurrentLocation}
                                className="text-xs font-bold text-primary hover:underline py-1.5 px-2 -mr-2 rounded-lg flex items-center gap-1"
                                disabled={locationLoading}
                            >
                                <MapPin className="w-3.5 h-3.5" aria-hidden="true" /> {locationLoading ? 'Finding location…' : 'Use my location'}
                            </button>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <label htmlFor="origin-lat" className="sr-only">Starting point latitude</label>
                                <input
                                    id="origin-lat"
                                    type="text"
                                    placeholder="Latitude"
                                    value={originLat}
                                    onChange={(e) => setOriginLat(e.target.value)}
                                    required
                                    className="w-full bg-muted/50 border border-input rounded-xl px-3 py-2.5 text-sm font-medium tabular-nums focus:ring-2 focus:ring-primary/50 outline-none transition-colors"
                                />
                            </div>
                            <div>
                                <label htmlFor="origin-lng" className="sr-only">Starting point longitude</label>
                                <input
                                    id="origin-lng"
                                    type="text"
                                    placeholder="Longitude"
                                    value={originLng}
                                    onChange={(e) => setOriginLng(e.target.value)}
                                    required
                                    className="w-full bg-muted/50 border border-input rounded-xl px-3 py-2.5 text-sm font-medium tabular-nums focus:ring-2 focus:ring-primary/50 outline-none transition-colors"
                                />
                            </div>
                        </div>
                    </fieldset>

                    <fieldset className="flex flex-col gap-1.5 border-0 p-0 m-0">
                        <legend className="text-xs font-bold uppercase tracking-wider text-muted-foreground ml-1 p-0 mb-1.5">Destination</legend>
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <label htmlFor="dest-lat" className="sr-only">Destination latitude</label>
                                <input
                                    id="dest-lat"
                                    type="text"
                                    placeholder="Latitude"
                                    value={destLat}
                                    onChange={(e) => setDestLat(e.target.value)}
                                    required
                                    className="w-full bg-muted/50 border border-input rounded-xl px-3 py-2.5 text-sm font-medium tabular-nums focus:ring-2 focus:ring-primary/50 outline-none transition-colors"
                                />
                            </div>
                            <div>
                                <label htmlFor="dest-lng" className="sr-only">Destination longitude</label>
                                <input
                                    id="dest-lng"
                                    type="text"
                                    placeholder="Longitude"
                                    value={destLng}
                                    onChange={(e) => setDestLng(e.target.value)}
                                    required
                                    className="w-full bg-muted/50 border border-input rounded-xl px-3 py-2.5 text-sm font-medium tabular-nums focus:ring-2 focus:ring-primary/50 outline-none transition-colors"
                                />
                            </div>
                        </div>
                    </fieldset>

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full bg-foreground text-background py-3.5 rounded-xl font-bold text-sm shadow-sm hover:opacity-90 active:scale-[0.99] transition-opacity disabled:opacity-50"
                    >
                        {loading ? 'Calculating route…' : 'Preview route'}
                    </button>
                </form>

                {savedRoutes.length > 0 && (
                    <section className="space-y-3">
                        <h2 className="text-sm font-bold text-foreground m-0">Saved Routes</h2>
                        <div className="flex gap-2 overflow-x-auto pb-2">
                            {savedRoutes.map(route => (
                                <button
                                    key={route.id}
                                    type="button"
                                    onClick={() => handleSelectSavedRoute(route)}
                                    className="flex items-center gap-1.5 whitespace-nowrap px-4 py-2.5 bg-secondary text-secondary-foreground text-xs font-bold rounded-full hover:bg-secondary/80 transition-colors"
                                >
                                    <Star className="w-3.5 h-3.5" aria-hidden="true" />
                                    {route.name}
                                </button>
                            ))}
                        </div>
                    </section>
                )}

                {routeStats && (
                    <div className="bg-card border border-border rounded-3xl p-5 shadow-sm space-y-5">
                        <div className="flex items-center gap-2 text-primary font-bold">
                            <PersonStanding className="w-5 h-5" aria-hidden="true" />
                            <span>Route Details</span>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div className="bg-muted/50 p-3 rounded-2xl flex flex-col items-center justify-center text-center">
                                <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1">Distance</span>
                                <span className="text-lg font-black text-foreground tabular-nums">{(routeStats.distance / 1000).toFixed(2)} km</span>
                            </div>
                            <div className="bg-muted/50 p-3 rounded-2xl flex flex-col items-center justify-center text-center">
                                <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-1">Estimated time</span>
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
                                type="button"
                                onClick={() => setShowSaveForm(open => !open)}
                                disabled={savingRoute}
                                aria-expanded={showSaveForm}
                                className="flex-1 py-3 bg-secondary text-secondary-foreground text-xs font-bold rounded-xl hover:bg-secondary/80 transition-colors disabled:opacity-50"
                            >
                                {showSaveForm ? 'Cancel' : 'Save Route'}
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

                        {showSaveForm && (
                            <form onSubmit={handleSaveRoute} className="flex gap-2 pt-1">
                                <label htmlFor="saved-route-name" className="sr-only">Route name</label>
                                <input
                                    id="saved-route-name"
                                    type="text"
                                    value={routeName}
                                    onChange={e => setRouteName(e.target.value)}
                                    placeholder="Route name (e.g., Home to campus)"
                                    required
                                    disabled={savingRoute}
                                    className="flex-1 bg-muted/50 border border-input rounded-xl px-3 py-2 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/50"
                                />
                                <button
                                    type="submit"
                                    disabled={savingRoute || !routeName.trim()}
                                    className="px-4 py-2 bg-primary text-primary-foreground text-xs font-bold rounded-xl hover:bg-primary/90 transition-colors disabled:opacity-50"
                                >
                                    {savingRoute ? 'Saving…' : 'Save'}
                                </button>
                            </form>
                        )}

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
        </main>
    );
}
