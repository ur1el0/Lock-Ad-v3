from django.urls import path, include
from rest_framework.routers import DefaultRouter
from navigation.views import (
    geocode_view,
    reverse_geocode_view,
    route_preview_view,
    SavedRouteViewSet,
)

router = DefaultRouter()
router.register(r'saved-routes', SavedRouteViewSet, basename='saved-route')

urlpatterns = [
    path('geocode/', geocode_view, name='navigation-geocode'),
    path('reverse/', reverse_geocode_view, name='navigation-reverse-geocode'),
    path('routes/preview/', route_preview_view, name='route-preview'),
    path('', include(router.urls)),
]
