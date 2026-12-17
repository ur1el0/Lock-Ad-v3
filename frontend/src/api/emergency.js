import { csrfClient, getAllPages } from './client';

export async function getEmergencyContacts() {
    return getAllPages('/api/emergency/contacts/');
}

export async function addEmergencyContact(data) {
    return csrfClient('/api/emergency/contacts/', {
        method: 'POST',
        body: data,
    });
}

export async function deleteEmergencyContact(id) {
    return csrfClient(`/api/emergency/contacts/${id}/`, {
        method: 'DELETE',
    });
}
