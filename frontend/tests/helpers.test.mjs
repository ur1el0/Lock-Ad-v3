import test from 'node:test';
import assert from 'node:assert/strict';

import { unwrapList } from '../src/utils/pagination.js';
import {
    createSignalPopupNode,
    createIncidentPopupNode,
    createLocationPopupNode,
} from '../src/utils/popupDom.js';
import { extractFieldErrors, getErrorDetails } from '../src/api/client.js';
import { describeWeatherCode } from '../src/utils/weather.js';

function createFakeDocument() {
    return {
        createElement(tag) {
            return {
                tagName: tag.toUpperCase(),
                className: '',
                style: {},
                children: [],
                _text: '',
                set textContent(value) {
                    this._text = String(value);
                },
                get textContent() {
                    return this._text + this.children.map(child => child.textContent).join('');
                },
                appendChild(node) {
                    this.children.push(node);
                    return node;
                },
                querySelectorAll() {
                    const found = [];
                    const walk = (n) => {
                        for (const c of n.children) {
                            found.push(c);
                            walk(c);
                        }
                    };
                    walk(this);
                    return found;
                },
            };
        },
    };
}

test('unwrapList handles DRF paginated objects, arrays, and invalid payloads', () => {
    assert.deepEqual(unwrapList({ count: 2, next: null, previous: null, results: [{ id: 1 }, { id: 2 }] }), [{ id: 1 }, { id: 2 }]);
    assert.deepEqual(unwrapList([{ id: 3 }]), [{ id: 3 }]);
    assert.deepEqual(unwrapList(null), []);
    assert.deepEqual(unwrapList(undefined), []);
    assert.deepEqual(unwrapList({ detail: 'error' }), []);
});

test('popup DOM builders store untrusted HTML payloads strictly as textContent (XSS-safe)', () => {
    const doc = createFakeDocument();
    const xssPayload = '<img src=x onerror="alert(1)"><script>alert(2)</script>';

    const signalNode = createSignalPopupNode({ name: xssPayload, signal_type: 'POLICE' }, doc);
    assert.equal(signalNode.children[0].tagName, 'STRONG');
    assert.equal(signalNode.children[0]._text, xssPayload);
    assert.ok(signalNode.children.every(c => ['STRONG', 'SPAN'].includes(c.tagName)));

    const incidentNode = createIncidentPopupNode({
        incident_type: 'HAZARD',
        status: 'APPROVED',
        description: xssPayload,
    }, doc);
    assert.equal(incidentNode.children[2].tagName, 'P');
    assert.equal(incidentNode.children[2]._text, xssPayload);
    assert.ok(incidentNode.children.every(c => ['STRONG', 'SPAN', 'P'].includes(c.tagName)));

    const locNode = createLocationPopupNode(xssPayload, 18.4, doc);
    assert.equal(locNode.children[0]._text, xssPayload);
    assert.match(locNode.children[1]._text, /±18m/);
});

test('extractFieldErrors and getErrorDetails preserve per-field DRF validation errors', () => {
    const payload = {
        username: ['An account with this username already exists.'],
        password_confirm: ['Passwords do not match.'],
    };

    const fields = extractFieldErrors(payload);
    assert.deepEqual(fields, {
        username: ['That username is already taken. Choose a different username.'],
        password_confirm: ['Passwords don’t match. Enter the same password in both fields.'],
    });

    const multi = getErrorDetails(400, '/api/auth/register/', payload);
    assert.equal(multi.message, 'Please fix the highlighted fields below.');
    assert.equal(multi.fieldErrors.username[0], 'That username is already taken. Choose a different username.');

    const single = getErrorDetails(400, '/api/auth/register/', { username: ['This field is required.'] });
    assert.equal(single.message, 'Username: This field is required.');

    const login401 = getErrorDetails(401, '/api/auth/login/', {});
    assert.equal(login401.message, 'Incorrect username or password.');
});

test('describeWeatherCode maps Open-Meteo WMO codes to readable strings', () => {
    assert.equal(describeWeatherCode(0), 'Clear sky');
    assert.equal(describeWeatherCode(61), 'Light rain');
    assert.equal(describeWeatherCode(95), 'Thunderstorm');
    assert.equal(describeWeatherCode(null), 'Conditions unavailable');
});
