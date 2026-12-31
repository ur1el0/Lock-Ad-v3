from django.contrib.auth.models import User
from rest_framework import status
from rest_framework.test import APITestCase

from .models import EmergencyContact


class EmergencyContactAPITests(APITestCase):
    def setUp(self):
        self.user_a = User.objects.create_user(username='alice', password='password123')
        self.user_b = User.objects.create_user(username='bob', password='password123')
        self.admin = User.objects.create_superuser(username='admin', password='password123')
        self.url = '/api/emergency/contacts/'
        self.contact_a = EmergencyContact.objects.create(
            user=self.user_a,
            name='Maria Santos',
            phone_number='+639171234567',
            relationship='Parent',
        )

    def test_owner_can_update_partial_update_and_delete_contact(self):
        detail_url = f'{self.url}{self.contact_a.id}/'
        self.client.force_authenticate(user=self.user_a)

        patch_response = self.client.patch(
            detail_url,
            {'relationship': 'Guardian'},
            format='json',
        )
        self.assertEqual(patch_response.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_response.data['relationship'], 'Guardian')

        put_response = self.client.put(
            detail_url,
            {
                'name': 'Maria Cruz',
                'phone_number': '+639179876543',
                'relationship': 'Parent',
            },
            format='json',
        )
        self.assertEqual(put_response.status_code, status.HTTP_200_OK)
        self.assertEqual(put_response.data['name'], 'Maria Cruz')

        delete_response = self.client.delete(detail_url)
        self.assertEqual(delete_response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(EmergencyContact.objects.filter(pk=self.contact_a.id).exists())

    def test_non_owner_cannot_view_update_or_delete_contact(self):
        detail_url = f'{self.url}{self.contact_a.id}/'
        self.client.force_authenticate(user=self.user_b)

        self.assertEqual(self.client.get(detail_url).status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(
            self.client.patch(detail_url, {'name': 'Hijack'}, format='json').status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(self.client.delete(detail_url).status_code, status.HTTP_404_NOT_FOUND)

    def test_staff_can_manage_contacts(self):
        detail_url = f'{self.url}{self.contact_a.id}/'
        self.client.force_authenticate(user=self.admin)

        response = self.client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        items = response.data.get('results', response.data)
        self.assertEqual(len(items), 1)
        self.assertEqual(self.client.delete(detail_url).status_code, status.HTTP_204_NO_CONTENT)

    def test_server_enforces_max_three_contacts_per_user(self):
        self.client.force_authenticate(user=self.user_a)
        for idx in range(2):
            resp = self.client.post(
                self.url,
                {
                    'name': f'Contact {idx + 2}',
                    'phone_number': f'+63917000000{idx}',
                    'relationship': 'Sibling',
                },
                format='json',
            )
            self.assertEqual(resp.status_code, status.HTTP_201_CREATED)

        fourth = self.client.post(
            self.url,
            {
                'name': 'Contact 4',
                'phone_number': '+639170000009',
                'relationship': 'Friend',
            },
            format='json',
        )
        self.assertEqual(fourth.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(EmergencyContact.objects.filter(user=self.user_a).count(), 3)
