import os
import json
from datetime import datetime

BASE_DIR = os.getcwd()
PYDATA_DIR = os.path.join(BASE_DIR, 'Pydata')
QUIZJOIN_PATH = os.path.join(PYDATA_DIR, 'registeredplayer.json')
LEGACY_QUIZJOIN = os.path.join(PYDATA_DIR, 'guessjoin.txt')
PUZZLE_PATH = os.path.join(PYDATA_DIR, '4images.json')
IMAGES_DIR = os.path.join(PYDATA_DIR, '4images')
SETTINGS_PATH = os.path.join(PYDATA_DIR, 'settings.json')

DEFAULT_SETTINGS = {
    "AUTHORIZED_ADMINS": ["chicago311", "LesterRonquillo", "Aldrin1212"],
    "POINTS_PER_CORRECT_ANSWER": 5,
    "HINT_PENALTY": 1,
    "MAX_HINTS": 4,
    "AUTO_NEXT_ENABLED": True,
    "NEXT_GAME_DELAY": 60,
    "USE_DESIGNATED_CHAT": False,
    "CHAT_ID": None,
    "CHAT_HERE": ""
}


def ensure_pydata_dir():
    os.makedirs(PYDATA_DIR, exist_ok=True)


def load_settings():
    """Load runtime settings from `Pydata/settings.json`.
    If the file does not exist, create it with defaults.
    """
    ensure_pydata_dir()
    try:
        if not os.path.exists(SETTINGS_PATH):
            with open(SETTINGS_PATH, 'w') as f:
                json.dump(DEFAULT_SETTINGS, f, indent=4)
            return DEFAULT_SETTINGS.copy()

        with open(SETTINGS_PATH, 'r') as f:
            data = json.load(f)
            # Merge with defaults to ensure missing keys are filled
            merged = DEFAULT_SETTINGS.copy()
            merged.update(data)
            return merged
    except Exception:
        return DEFAULT_SETTINGS.copy()


def save_settings(new_settings: dict) -> None:
    """Atomically save settings to `Pydata/settings.json`."""
    ensure_pydata_dir()
    temp_path = f"{SETTINGS_PATH}.tmp"
    merged = DEFAULT_SETTINGS.copy()
    merged.update(new_settings)
    with open(temp_path, 'w') as f:
        json.dump(merged, f, indent=4)
    os.replace(temp_path, SETTINGS_PATH)


def get_setting(key, default=None):
    return load_settings().get(key, DEFAULT_SETTINGS.get(key, default))
