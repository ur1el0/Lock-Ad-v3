import os
import django


def main():
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend.settings')
    django.setup()

    from django.conf import settings
    from safety_data.models import SafetySignal, IncidentReport

    if not settings.DEBUG:
        raise SystemExit('Refusing to run destructive seed_mock_data.py when DEBUG is False.')

    print("Clearing old data...")
    SafetySignal.objects.all().delete()
    IncidentReport.objects.all().delete()

    # Sample Lucena City coordinates matching default map center (13.9414, 121.6236)
    signals = [
        {'source': 'LGU', 'signal_type': 'CCTV', 'name': 'Intersection CCTV', 'latitude': '13.9410', 'longitude': '121.6230'},
        {'source': 'LGU', 'signal_type': 'LIGHT', 'name': 'Street Light', 'latitude': '13.9450', 'longitude': '121.6250'},
        {'source': 'LGU', 'signal_type': 'MEDICAL', 'name': 'Barangay Clinic', 'latitude': '13.9400', 'longitude': '121.6200'},
    ]

    print("Creating Safety Signals...")
    for signal in signals:
        SafetySignal.objects.create(**signal)

    incidents = [
        {'incident_type': 'HAZARD', 'description': 'Deep pothole', 'latitude': '13.9420', 'longitude': '121.6240', 'status': 'APPROVED'},
        {'incident_type': 'LIGHTING', 'description': 'Broken light', 'latitude': '13.9430', 'longitude': '121.6220', 'status': 'APPROVED'},
    ]

    print("Creating Incidents...")
    for incident in incidents:
        IncidentReport.objects.create(**incident)

    print("Done! Mock data seeded.")


if __name__ == '__main__':
    main()
