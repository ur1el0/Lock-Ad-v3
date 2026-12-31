import L from 'leaflet';

function createPinIcon(svgBody, { width = 28, height = 34, anchorX = 14, anchorY = 32, popupY = -28 } = {}) {
    return L.divIcon({
        className: 'lockad-div-icon',
        html: svgBody,
        iconSize: [width, height],
        iconAnchor: [anchorX, anchorY],
        popupAnchor: [0, popupY],
    });
}

const SIGNAL_STYLES = {
    POLICE: {
        bg: '#14322b',
        stroke: '#f7f5ef',
        glyph: '<path d="M12 6.5 16.5 8v3.6c0 2.7-1.9 4.8-4.5 5.9-2.6-1.1-4.5-3.2-4.5-5.9V8L12 6.5Z" fill="#f7f5ef" stroke="none"/>',
    },
    MEDICAL: {
        bg: '#9f1239',
        stroke: '#fff1f2',
        glyph: '<path d="M10.8 7.5h2.4v3.3h3.3v2.4h-3.3v3.3h-2.4v-3.3H7.5v-2.4h3.3V7.5Z" fill="#fffdf8" stroke="none"/>',
    },
    CCTV: {
        bg: '#1e4e5f',
        stroke: '#f0fdfa',
        glyph: '<rect x="6.5" y="9" width="8.5" height="6" rx="1.2" fill="#f7f5ef" stroke="none"/><path d="M15.5 11 18.5 9.2v5.6L15.5 13Z" fill="#f7f5ef" stroke="none"/>',
    },
    LIGHT: {
        bg: '#b45309',
        stroke: '#fef3c7',
        glyph: '<circle cx="12" cy="11" r="3.4" fill="#fef3c7" stroke="none"/><rect x="10.7" y="14.2" width="2.6" height="2.4" rx="0.6" fill="#fef3c7" stroke="none"/>',
    },
};

const INCIDENT_COLORS = {
    LIGHTING: '#d97706',
    HAZARD: '#c2410c',
    INCIDENT: '#be123c',
    ACCIDENT: '#991b1b',
};

const signalIconCache = new globalThis.Map();
const incidentIconCache = new globalThis.Map();

export function getSignalIcon(signalType) {
    const key = SIGNAL_STYLES[signalType] ? signalType : 'LIGHT';
    if (signalIconCache.has(key)) return signalIconCache.get(key);
    const { bg, stroke, glyph } = SIGNAL_STYLES[key];
    const icon = createPinIcon(
        `<svg viewBox="0 0 24 24" width="26" height="26" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <circle cx="12" cy="12" r="10.5" fill="${bg}" stroke="${stroke}" stroke-width="2"/>
            ${glyph}
        </svg>`,
        { width: 26, height: 26, anchorX: 13, anchorY: 13, popupY: -12 },
    );
    signalIconCache.set(key, icon);
    return icon;
}

export function getIncidentIcon(incidentType, status = 'APPROVED') {
    const key = `${incidentType}:${status}`;
    if (incidentIconCache.has(key)) return incidentIconCache.get(key);
    const fill = INCIDENT_COLORS[incidentType] || '#b91c1c';
    const dash = status === 'PENDING' ? 'stroke-dasharray="3 2"' : '';
    const icon = createPinIcon(
        `<svg viewBox="0 0 28 34" width="28" height="34" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M14 2C7.4 2 2 7.3 2 13.8 2 22.4 14 32 14 32s12-9.6 12-18.2C26 7.3 20.6 2 14 2Z" fill="${fill}" stroke="#fffdf8" stroke-width="2" ${dash}/>
            <path d="M14 8.5v7" stroke="#fffdf8" stroke-width="2.4" stroke-linecap="round"/>
            <circle cx="14" cy="19.5" r="1.6" fill="#fffdf8"/>
        </svg>`,
        { width: 28, height: 34, anchorX: 14, anchorY: 32, popupY: -28 },
    );
    incidentIconCache.set(key, icon);
    return icon;
}

export const gpsLocationIcon = L.divIcon({
    className: 'lockad-div-icon',
    html: '<div class="lockad-gps-dot" style="width:16px;height:16px;background:#2563eb;border:3px solid #ffffff;border-radius:9999px;"></div>',
    iconSize: [16, 16],
    iconAnchor: [8, 8],
    popupAnchor: [0, -10],
});

export const originIcon = createPinIcon(
    `<svg viewBox="0 0 26 26" width="26" height="26" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <circle cx="13" cy="13" r="10" fill="#14322b" stroke="#fffdf8" stroke-width="3"/>
        <circle cx="13" cy="13" r="4" fill="#6ee7b7"/>
    </svg>`,
    { width: 26, height: 26, anchorX: 13, anchorY: 13, popupY: -12 },
);

export const destIcon = createPinIcon(
    `<svg viewBox="0 0 28 36" width="28" height="36" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M14 2C7.4 2 2 7.3 2 13.8 2 23 14 34 14 34s12-11 12-20.2C26 7.3 20.6 2 14 2Z" fill="#14322b" stroke="#fffdf8" stroke-width="2.2"/>
        <circle cx="14" cy="13.5" r="4.5" fill="#f59e0b"/>
    </svg>`,
    { width: 28, height: 36, anchorX: 14, anchorY: 34, popupY: -30 },
);

export const draftPinIcon = createPinIcon(
    `<svg viewBox="0 0 34 42" width="34" height="42" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M17 2C9.3 2 3 8.2 3 15.8 3 26.2 17 39.5 17 39.5S31 26.2 31 15.8C31 8.2 24.7 2 17 2Z" fill="#b45309" stroke="#fffdf8" stroke-width="2.5"/>
        <circle cx="17" cy="15.5" r="5" fill="#fffdf8"/>
        <circle cx="17" cy="15.5" r="2.2" fill="#14322b"/>
    </svg>`,
    { width: 34, height: 42, anchorX: 17, anchorY: 40, popupY: -36 },
);
