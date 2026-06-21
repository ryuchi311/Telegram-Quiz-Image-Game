"""Simple smoke test for the admin settings API.

Run this while the Flask admin is running (admin_flask.py runs on port 8000).
It will: GET current settings, POST a small change, verify the change, then restore the original settings.
"""
import requests
import sys

BASE = 'http://127.0.0.1:8000'
TIMEOUT = 5


def get_settings():
    r = requests.get(f"{BASE}/api/settings", timeout=TIMEOUT)
    r.raise_for_status()
    data = r.json()
    if not data.get('ok'):
        raise RuntimeError('GET /api/settings returned error: %s' % data)
    return data['settings']


def post_settings(payload):
    r = requests.post(f"{BASE}/api/settings", json=payload, timeout=TIMEOUT)
    r.raise_for_status()
    data = r.json()
    if not data.get('ok'):
        raise RuntimeError('POST /api/settings returned error: %s' % data)
    return data['settings']


def main():
    print('Fetching current settings...')
    orig = get_settings()
    print('Current NEXT_GAME_DELAY:', orig.get('NEXT_GAME_DELAY'))
    print('Current AUTO_NEXT_ENABLED:', orig.get('AUTO_NEXT_ENABLED'))

    # Prepare a small change
    new = {
        'NEXT_GAME_DELAY': int(orig.get('NEXT_GAME_DELAY', 60)) + 1,
        'AUTO_NEXT_ENABLED': not bool(orig.get('AUTO_NEXT_ENABLED', True))
    }

    print('Applying temporary change:', new)
    try:
        updated = post_settings(new)
    except Exception as e:
        print('Failed to POST settings:', e)
        sys.exit(2)

    # Verify
    verified = get_settings()
    if int(verified.get('NEXT_GAME_DELAY')) != int(new['NEXT_GAME_DELAY']) or bool(verified.get('AUTO_NEXT_ENABLED')) != bool(new['AUTO_NEXT_ENABLED']):
        print('Verification failed. Settings did not change as expected.')
        print('Server returned:', verified)
        # Try to restore and exit failure
        try:
            post_settings(orig)
        except Exception:
            pass
        sys.exit(3)

    print('Change verified. Restoring original settings...')
    post_settings(orig)
    print('Restored. Smoke test passed.')


if __name__ == '__main__':
    try:
        main()
    except Exception as e:
        print('Error during smoke test:', e)
        sys.exit(1)
