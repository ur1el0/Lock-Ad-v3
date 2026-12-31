from django.db import transaction
from rest_framework import permissions, viewsets
from rest_framework.exceptions import ValidationError
from .models import EmergencyContact
from .serializers import EmergencyContactSerializer

MAX_EMERGENCY_CONTACTS_PER_USER = 3


class EmergencyContactViewSet(viewsets.ModelViewSet):
    serializer_class = EmergencyContactSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        """
        Queryset Isolation:
        Moderators see all contacts. Users can only see, update, or delete their own.
        """
        user = self.request.user
        if user.is_staff:
            return EmergencyContact.objects.all().order_by('-created_at')
        return EmergencyContact.objects.filter(user=user).order_by('-created_at')

    def perform_create(self, serializer):
        with transaction.atomic():
            if (
                EmergencyContact.objects.filter(user=self.request.user).count()
                >= MAX_EMERGENCY_CONTACTS_PER_USER
            ):
                raise ValidationError({
                    'detail': f'You can save at most {MAX_EMERGENCY_CONTACTS_PER_USER} emergency contacts.'
                })
            serializer.save(user=self.request.user)
