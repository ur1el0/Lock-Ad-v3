/**
 * Build safe DOM nodes for Leaflet popups using createElement + textContent.
 * Zero raw HTML string interpolation prevents stored XSS from untrusted report/OSM text.
 */
function createRow(doc, tag, text, className) {
    const el = doc.createElement(tag);
    if (className) el.className = className;
    el.textContent = text;
    return el;
}

export function createSignalPopupNode(signal, doc = document) {
    const wrapper = doc.createElement('div');
    wrapper.style.minWidth = '150px';
    wrapper.style.fontFamily = 'system-ui, -apple-system, sans-serif';

    const title = createRow(doc, 'strong', String(signal?.name || 'Safety Signal'));
    title.style.display = 'block';
    title.style.fontSize = '13px';
    title.style.color = '#14322b';
    wrapper.appendChild(title);

    const typeLabel = String(signal?.signal_type || 'SIGNAL').replaceAll('_', ' ');
    const meta = createRow(doc, 'span', `Verified signal · ${typeLabel}`);
    meta.style.display = 'block';
    meta.style.fontSize = '11px';
    meta.style.color = '#4f5e58';
    meta.style.marginTop = '2px';
    wrapper.appendChild(meta);

    return wrapper;
}

export function createIncidentPopupNode(incident, doc = document) {
    const wrapper = doc.createElement('div');
    wrapper.style.minWidth = '170px';
    wrapper.style.fontFamily = 'system-ui, -apple-system, sans-serif';

    const typeText = String(incident?.incident_type || 'INCIDENT').replaceAll('_', ' ');
    const title = createRow(doc, 'strong', typeText);
    title.style.display = 'block';
    title.style.fontSize = '13px';
    title.style.color = '#991b1b';
    wrapper.appendChild(title);

    const statusLine = createRow(doc, 'span', `Status: ${String(incident?.status || 'UNKNOWN')}`);
    statusLine.style.display = 'block';
    statusLine.style.fontSize = '11px';
    statusLine.style.fontWeight = '600';
    statusLine.style.color = '#4f5e58';
    statusLine.style.marginTop = '2px';
    wrapper.appendChild(statusLine);

    if (incident?.description) {
        const desc = createRow(doc, 'p', String(incident.description));
        desc.style.margin = '6px 0 0 0';
        desc.style.fontSize = '12px';
        desc.style.lineHeight = '1.35';
        desc.style.color = '#18231f';
        desc.style.wordBreak = 'break-word';
        wrapper.appendChild(desc);
    }

    return wrapper;
}

export function createLocationPopupNode(label, accuracyMeters, doc = document) {
    const wrapper = doc.createElement('div');
    wrapper.style.fontFamily = 'system-ui, -apple-system, sans-serif';

    const title = createRow(doc, 'strong', String(label || 'Your location'));
    title.style.display = 'block';
    title.style.fontSize = '12px';
    title.style.color = '#14322b';
    wrapper.appendChild(title);

    if (Number.isFinite(accuracyMeters)) {
        const detail = createRow(doc, 'span', `Accuracy radius: ±${Math.round(accuracyMeters)}m`);
        detail.style.display = 'block';
        detail.style.fontSize = '11px';
        detail.style.color = '#4f5e58';
        detail.style.marginTop = '2px';
        wrapper.appendChild(detail);
    }

    return wrapper;
}
