import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
    getRoutePreview,
    getSavedRoutes,
    createSavedRoute,
    deleteSavedRoute,
    geocodeAddress,
} from "../api/navigation";
import { getAiAdvisory, getWeather } from "../api/safety";
import { APIError } from "../api/client";
import { unwrapList } from "../utils/pagination";
import { describeWeatherCode } from "../utils/weather";
import {
    Cloud, Sun, CloudRain, CloudLightning, Sparkles, Shield,
    Star, MapPin, PersonStanding, AlertTriangle, Search, Trash2, Map as MapIcon
} from 'lucide-react';
import { useRoute } from "../context/RouteContext";

function AddressSearchInput({ label, placeholder, onSelect, onPickOnMap, onUseGps, gpsLoading }) {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState([]);
    const [searching, setSearching] = useState(false);
    const [searchNote, setSearchNote] = useState('');

    useEffect(() => {
        const trimmed = query.trim();
        if (trimmed.length < 3) {
            return undefined;
        }

        let cancelled = false;
        const timer = setTimeout(async () => {
            setSearching(true);
            setSearchNote('');
            try {
                const payload = await geocodeAddress(trimmed);
                if (cancelled) return;
                const items = Array.isArray(payload?.results) ? payload.results : [];
                setResults(items);
                if (!items.length) setSearchNote('No Philippine matches found.');
            } catch {
                if (cancelled) return;
                setResults([]);
                setSearchNote('Address search unavailable — use map pin or coordinates.');
            } finally {
                if (!cancelled) setSearching(false);
            }
        }, 350);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [query]);

    return (
        <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.08em] text-foreground">{label}</span>
                <div className="flex items-center gap-3">
                    {onUseGps && (
                        <button
                            type="button"
                            onClick={onUseGps}
                            disabled={gpsLoading}
                            className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 disabled:opacity-60"
                        >
                            <MapPin className="w-3 h-3" aria-hidden="true" />
                            {gpsLoading ? 'Locating…' : 'Use GPS'}
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={onPickOnMap}
                        className="text-xs font-semibold text-accent hover:underline flex items-center gap-1"
                    >
                        <MapIcon className="w-3 h-3" aria-hidden="true" />
                        Pick on Map
                    </button>
                </div>
            </div>

            <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <input
                    type="search"
                    value={query}
                    onChange={(e) => {
                        const next = e.target.value;
                        setQuery(next);
                        if (next.trim().length < 3) {
                            setResults([]);
                            setSearchNote('');
                        }
                    }}
                    placeholder={placeholder}
                    aria-label={`Search ${label} address`}
                    className="w-full rounded-lg border border-input bg-background py-2 pl-8 pr-3 text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/25"
                />
            </div>

            {searching && (
                <p className="m-0 text-xs text-muted-foreground">Searching…</p>
            )}
            {searchNote && !searching && (
                <p className="m-0 text-xs text-muted-foreground">{searchNote}</p>
            )}
            {results.length > 0 && (
                <ul className="m-0 max-h-40 list-none overflow-y-auto rounded-lg border border-border bg-card p-1 shadow-sm">
                    {results.map((item, idx) => (
                        <li key={`${item.lat}-${item.lng}-${idx}`}>
                            <button
                                type="button"
                                onClick={() => {
                                    onSelect(item.lat, item.lng);
                                    setQuery(item.display_name);
                                    setResults([]);
                                    setSearchNote('');
                                }}
                                className="w-full rounded px-2.5 py-2 text-left text-xs text-foreground transition hover:bg-muted"
                            >
                                {item.display_name}
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

export function RoutePlannerPage() {
    const navigate = useNavigate();
    const {
        originLat, setOriginLat,
        originLng, setOriginLng,
        destLat, setDestLat,
        destLng, setDestLng,
        setOrigin, setDestination,
        routeStats, setRouteStats,
        setRouteGeometry,
        aiAdvisory, setAiAdvisory,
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
    const weatherLabel = weather ? describeWeatherCode(weather.weathercode) : '';

    useEffect(() => {
        getSavedRoutes()
            .then(data => setSavedRoutes(unwrapList(data)))
            .catch(err => console.error("Failed to fetch saved routes", err));
    }, []);

    useEffect(() => {
        if (!originLat || !originLng) return undefined;
        let cancelled = false;
        const requestedOriginKey = `${originLat},${originLng}`;
        getWeather(originLat, originLng)
            .then(data => {
                if (!cancelled) {
                    setWeatherSnapshot({ originKey: requestedOriginKey, data });
                }
            })
            .catch(err => console.error("Failed to fetch weather", err));
        return () => {
            cancelled = true;
        };
    }, [originLat, originLng]);

    const handleUseCurrentLocation = () => {
        if (!navigator.geolocation) {
            setError("Location access isn’t available in this browser. Pick a pin or enter coordinates instead.");
            return;
        }
        setLocationLoading(true);
        navigator.geolocation.getCurrentPosition(
            (position) => {
                setOrigin(position.coords.latitude, position.coords.longitude);
                setLocationLoading(false);
            },
            () => {
                setError("We couldn’t get your location. Check browser permissions and try again.");
                setLocationLoading(false);
            },
            { enableHighAccuracy: true, timeout: 10000 },
        );
    };

    const handleSelectSavedRoute = (route) => {
        setOrigin(route.origin_lat, route.origin_lng);
        setDestination(route.dest_lat, route.dest_lng);
    };

    const handleDeleteSavedRoute = async (routeId) => {
        if (!window.confirm("Remove this saved route?")) return;
        try {
            await deleteSavedRoute(routeId);
            setSavedRoutes(prev => prev.filter(route => route.id !== routeId));
        } catch (err) {
            setError(err instanceof APIError ? err.message : 'Could not delete saved route.');
        }
    };

    const handleSaveRoute = async () => {
        const name = window.prompt("Enter a name for this route:");
        if (!name || !name.trim()) return;

        setSavingRoute(true);
        try {
            const newRoute = await createSavedRoute({
                name: name.trim(),
                origin_lat: parseFloat(originLat),
                origin_lng: parseFloat(originLng),
                dest_lat: parseFloat(destLat),
                dest_lng: parseFloat(destLng),
            });
            setSavedRoutes(prev => [newRoute, ...prev]);
        } catch (err) {
            setError(err instanceof APIError ? err.message : 'We couldn’t save this route. Try again.');
        } finally {
            setSavingRoute(false);
        }
    };

    async function handleFetchRoute(e) {
        if (e) e.preventDefault();
        setLoading(true);
        setError(null);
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
                score: data.safety_score,
                advisories: data.advisories,
            });
        } catch (err) {
            setError(
                err instanceof APIError
                    ? err.message
                    : 'We couldn’t load a route preview. Check your connection and try again.',
            );
        } finally {
            setLoading(false);
        }
    }

    const requestAiAdvisory = async () => {
        if (!routeStats) return;
        setFetchingAi(true);
        setAiAdvisory(null);

        try {
            const result = await getAiAdvisory(
                {
                    distance_meters: routeStats.distance,
                    duration_seconds: routeStats.duration,
                },
                weather,
            );
            setAiAdvisory(result);
        } catch (err) {
            setError(err instanceof APIError ? err.message : 'We couldn’t load the advisory. Try again.');
        } finally {
            setFetchingAi(false);
        }
    };

    const getWeatherIcon = (condition) => {
        if (!condition) return <Cloud className="w-5 h-5" aria-hidden="true" />;
        const lower = condition.toLowerCase();
        if (lower.includes('rain') || lower.includes('drizzle') || lower.includes('shower')) {
            return <CloudRain className="w-5 h-5 text-sky-700" aria-hidden="true" />;
        }
        if (lower.includes('thunder')) {
            return <CloudLightning className="w-5 h-5 text-amber-700" aria-hidden="true" />;
        }
        if (lower.includes('clear')) {
            return <Sun className="w-5 h-5 text-amber-600" aria-hidden="true" />;
        }
        return <Cloud className="w-5 h-5 text-muted-foreground" aria-hidden="true" />;
    };

    return (
        <div className="min-h-screen bg-background pb-24 pt-6 px-4 lockad-fade-in">
            <div className="max-w-md mx-auto space-y-5">
                <header>
                    <p className="m-0 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
                        Walking corridor
                    </p>
                    <h1
                        className="text-2xl font-semibold text-foreground m-0 mt-1"
                        style={{ fontFamily: 'var(--font-display)' }}
                    >
                        Plan a route
                    </h1>
                    <p className="text-sm text-muted-foreground mt-1 mb-0">
                        Search a Philippine address, pick a pin on the map, or enter exact coordinates.
                    </p>
                </header>

                {weather && (
                    <div className="bg-card border border-border p-4 rounded-xl flex items-center justify-between shadow-sm">
                        <div className="flex flex-col">
                            <span className="text-[10px] font-mono font-semibold text-muted-foreground uppercase tracking-[0.12em]">Origin weather</span>
                            <span className="text-base font-bold text-foreground mt-0.5">{weatherLabel}</span>
                        </div>
                        <div className="flex items-center gap-3">
                            <span className="font-mono text-xl font-bold text-foreground">{Math.round(weather.temperature)}°C</span>
                            <div className="p-2 bg-muted rounded-lg">
                                {getWeatherIcon(weatherLabel)}
                            </div>
                        </div>
                    </div>
                )}

                <form onSubmit={handleFetchRoute} className="bg-card border border-border p-5 rounded-xl shadow-sm flex flex-col gap-5">
                    {error && (
                        <div role="alert" className="bg-red-50 border border-destructive/25 text-destructive text-sm font-medium p-3 rounded-lg flex items-center gap-2 lockad-slide-down">
                            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>{error}</span>
                        </div>
                    )}

                    <div className="space-y-2">
                        <AddressSearchInput
                            label="Starting point"
                            placeholder="Search street or landmark (PH)…"
                            onSelect={setOrigin}
                            onPickOnMap={() => navigate('/?pick=origin')}
                            onUseGps={handleUseCurrentLocation}
                            gpsLoading={locationLoading}
                        />
                        <div className="grid grid-cols-2 gap-2">
                            <input
                                type="text"
                                placeholder="Latitude"
                                aria-label="Starting point latitude"
                                value={originLat}
                                onChange={(e) => setOriginLat(e.target.value)}
                                required
                                className="bg-background border border-input rounded-lg px-3 py-2 font-mono text-xs focus:border-primary focus:ring-2 focus:ring-ring/25 outline-none"
                            />
                            <input
                                type="text"
                                placeholder="Longitude"
                                aria-label="Starting point longitude"
                                value={originLng}
                                onChange={(e) => setOriginLng(e.target.value)}
                                required
                                className="bg-background border border-input rounded-lg px-3 py-2 font-mono text-xs focus:border-primary focus:ring-2 focus:ring-ring/25 outline-none"
                            />
                        </div>
                    </div>

                    <div className="space-y-2 border-t border-border pt-4">
                        <AddressSearchInput
                            label="Destination"
                            placeholder="Search destination (PH)…"
                            onSelect={setDestination}
                            onPickOnMap={() => navigate('/?pick=destination')}
                        />
                        <div className="grid grid-cols-2 gap-2">
                            <input
                                type="text"
                                placeholder="Latitude"
                                aria-label="Destination latitude"
                                value={destLat}
                                onChange={(e) => setDestLat(e.target.value)}
                                required
                                className="bg-background border border-input rounded-lg px-3 py-2 font-mono text-xs focus:border-primary focus:ring-2 focus:ring-ring/25 outline-none"
                            />
                            <input
                                type="text"
                                placeholder="Longitude"
                                aria-label="Destination longitude"
                                value={destLng}
                                onChange={(e) => setDestLng(e.target.value)}
                                required
                                className="bg-background border border-input rounded-lg px-3 py-2 font-mono text-xs focus:border-primary focus:ring-2 focus:ring-ring/25 outline-none"
                            />
                        </div>
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full bg-primary text-primary-foreground py-3 rounded-lg font-semibold text-sm transition hover:bg-[#1f473e] disabled:opacity-50"
                    >
                        {loading ? 'Calculating route…' : 'Preview route'}
                    </button>
                </form>

                {savedRoutes.length > 0 && (
                    <div className="space-y-2.5">
                        <h2 className="text-xs font-mono font-semibold uppercase tracking-[0.12em] text-muted-foreground m-0">
                            Saved Routes
                        </h2>
                        <ul className="m-0 list-none space-y-2 p-0">
                            {savedRoutes.map(route => (
                                <li
                                    key={route.id}
                                    className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2"
                                >
                                    <button
                                        type="button"
                                        onClick={() => handleSelectSavedRoute(route)}
                                        className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs font-semibold text-foreground hover:text-primary"
                                    >
                                        <Star className="w-3.5 h-3.5 shrink-0 text-accent" aria-hidden="true" />
                                        <span className="truncate">{route.name}</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleDeleteSavedRoute(route.id)}
                                        aria-label={`Delete saved route ${route.name}`}
                                        className="rounded p-1 text-muted-foreground transition hover:bg-red-50 hover:text-destructive"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                {routeStats && (
                    <div className="bg-card border border-border rounded-xl p-5 shadow-sm space-y-4 lockad-slide-up">
                        <div className="flex items-center gap-2 text-primary font-bold text-sm">
                            <PersonStanding className="w-5 h-5" aria-hidden="true" />
                            <span>Route Summary</span>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div className="bg-muted p-3 rounded-lg flex flex-col items-center justify-center text-center">
                                <span className="text-[10px] font-mono font-bold text-muted-foreground uppercase tracking-wider mb-1">Distance</span>
                                <span className="font-mono text-lg font-bold text-foreground">{(routeStats.distance / 1000).toFixed(2)} km</span>
                            </div>
                            <div className="bg-muted p-3 rounded-lg flex flex-col items-center justify-center text-center">
                                <span className="text-[10px] font-mono font-bold text-muted-foreground uppercase tracking-wider mb-1">Context Score</span>
                                <span className={`font-mono text-lg font-bold ${routeStats.score >= 80 ? 'text-emerald-700' : routeStats.score >= 50 ? 'text-accent' : 'text-destructive'}`}>
                                    {routeStats.score}/100
                                </span>
                            </div>
                        </div>

                        {Array.isArray(routeStats.advisories) && routeStats.advisories.length > 0 && (
                            <ul className="m-0 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                                {routeStats.advisories.map((note, idx) => (
                                    <li key={idx}>{note}</li>
                                ))}
                            </ul>
                        )}

                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={handleSaveRoute}
                                disabled={savingRoute}
                                className="flex-1 py-2.5 bg-secondary text-secondary-foreground text-xs font-semibold rounded-lg hover:bg-muted transition disabled:opacity-50"
                            >
                                {savingRoute ? 'Saving…' : 'Save Route'}
                            </button>
                            <button
                                type="button"
                                onClick={requestAiAdvisory}
                                disabled={fetchingAi}
                                className="flex-[2] flex items-center justify-center gap-2 py-2.5 bg-primary text-primary-foreground text-xs font-semibold rounded-lg hover:bg-[#1f473e] transition disabled:opacity-50"
                            >
                                <Sparkles className="w-4 h-4" aria-hidden="true" />
                                {fetchingAi ? 'Analyzing…' : 'Get Route Advisory'}
                            </button>
                        </div>

                        {aiAdvisory && (
                            <div className="p-4 bg-muted border border-border rounded-lg lockad-fade-in">
                                <div className="flex items-center gap-2 text-primary font-bold text-xs uppercase tracking-[0.1em] mb-1.5">
                                    <Shield className="w-4 h-4 text-accent" aria-hidden="true" /> Advisory
                                </div>
                                <p className="m-0 text-sm leading-6 text-foreground">
                                    {aiAdvisory.advisory}
                                </p>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
