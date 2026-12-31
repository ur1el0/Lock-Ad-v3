import { createContext, useCallback, useContext, useState } from 'react';

const RouteContext = createContext(null);

export const RouteProvider = ({ children }) => {
    const [originLat, setOriginLatState] = useState('13.938100');
    const [originLng, setOriginLngState] = useState('121.623800');
    const [destLat, setDestLatState] = useState('13.944200');
    const [destLng, setDestLngState] = useState('121.617900');

    const [routeGeometry, setRouteGeometry] = useState(null);
    const [routeStats, setRouteStats] = useState(null);
    const [aiAdvisory, setAiAdvisory] = useState(null);
    const [isTracking, setIsTracking] = useState(false);

    const clearComputedRoute = useCallback(() => {
        setRouteGeometry(null);
        setRouteStats(null);
        setAiAdvisory(null);
    }, []);

    const setOriginLat = useCallback((value) => {
        setOriginLatState(String(value));
        clearComputedRoute();
    }, [clearComputedRoute]);

    const setOriginLng = useCallback((value) => {
        setOriginLngState(String(value));
        clearComputedRoute();
    }, [clearComputedRoute]);

    const setDestLat = useCallback((value) => {
        setDestLatState(String(value));
        clearComputedRoute();
    }, [clearComputedRoute]);

    const setDestLng = useCallback((value) => {
        setDestLngState(String(value));
        clearComputedRoute();
    }, [clearComputedRoute]);

    const setOrigin = useCallback((lat, lng) => {
        setOriginLatState(Number(lat).toFixed(6));
        setOriginLngState(Number(lng).toFixed(6));
        clearComputedRoute();
    }, [clearComputedRoute]);

    const setDestination = useCallback((lat, lng) => {
        setDestLatState(Number(lat).toFixed(6));
        setDestLngState(Number(lng).toFixed(6));
        clearComputedRoute();
    }, [clearComputedRoute]);

    return (
        <RouteContext.Provider value={{
            originLat, setOriginLat,
            originLng, setOriginLng,
            destLat, setDestLat,
            destLng, setDestLng,
            setOrigin, setDestination,
            clearComputedRoute,
            routeGeometry, setRouteGeometry,
            routeStats, setRouteStats,
            aiAdvisory, setAiAdvisory,
            isTracking, setIsTracking,
        }}>
            {children}
        </RouteContext.Provider>
    );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useRoute = () => useContext(RouteContext);
