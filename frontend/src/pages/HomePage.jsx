import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { useRoute } from "../context/RouteContext";
import { Map } from "../components/Map";
import { LogOut, MapPin } from 'lucide-react';

export function HomePage() {
    const { user, logout } = useAuth();
    const {
        originLat, originLng, destLat, destLng,
        routeGeometry, isTracking,
        setOrigin, setDestination,
    } = useRoute();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const pickMode = searchParams.get('pick');

    async function handleLogout() {
        await logout();
        navigate('/login');
    }

    function handleSetOrigin(latlng) {
        setOrigin(latlng.lat, latlng.lng);
        if (pickMode === 'origin') {
            setSearchParams({}, { replace: true });
            navigate('/route');
        }
    }

    function handleSetDestination(latlng) {
        setDestination(latlng.lat, latlng.lng);
        if (pickMode === 'destination') {
            setSearchParams({}, { replace: true });
            navigate('/route');
        }
    }

    return (
        <div className="h-screen w-screen relative bg-background overflow-hidden lockad-fade-in">
            <header className="absolute top-4 left-4 right-4 z-[900] flex justify-between items-start gap-3 pointer-events-none">
                <div className="bg-card/95 backdrop-blur-md border border-border px-3.5 py-2.5 rounded-xl shadow-sm pointer-events-auto flex items-center gap-3">
                    <div className="w-8 h-8 bg-primary text-primary-foreground rounded-lg flex items-center justify-center shrink-0">
                        <MapPin className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div>
                        <h1 className="text-sm font-bold tracking-tight text-foreground m-0 leading-tight">Lock-Ad</h1>
                        <p className="m-0 text-[10px] font-mono font-semibold text-muted-foreground uppercase tracking-[0.12em]">
                            {user?.role === 'MODERATOR' ? 'Moderator' : 'Resident'}
                        </p>
                    </div>
                </div>

                {pickMode && (
                    <div
                        role="status"
                        className="pointer-events-auto rounded-lg border border-accent/40 bg-card/95 px-3 py-2 text-xs font-semibold text-foreground shadow-sm"
                    >
                        Tap map to place <span className="text-accent">{pickMode}</span> pin
                    </div>
                )}

                <button
                    onClick={handleLogout}
                    className="bg-card/95 backdrop-blur-md border border-border p-2.5 rounded-xl shadow-sm pointer-events-auto text-muted-foreground hover:text-destructive hover:bg-red-50 transition-colors"
                    aria-label="Log out"
                >
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                </button>
            </header>

            <main className="w-full h-full pb-[72px]">
                <Map
                    routeGeometry={routeGeometry}
                    isTracking={isTracking}
                    origin={{ lat: parseFloat(originLat), lng: parseFloat(originLng) }}
                    destination={{ lat: parseFloat(destLat), lng: parseFloat(destLng) }}
                    onSetOrigin={handleSetOrigin}
                    onSetDestination={handleSetDestination}
                    user={user}
                />
            </main>
        </div>
    );
}
