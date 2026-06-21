import os
import json
import time
import subprocess
import platform
from datetime import datetime
from pathlib import Path

import psutil
import streamlit as st

# Paths
BASE_DIR = os.getcwd()
PYDATA_DIR = os.path.join(BASE_DIR, 'Pydata')
IMAGES_DIR = os.path.join(PYDATA_DIR, '4images')
IMAGES_JSON = os.path.join(PYDATA_DIR, '4images.json')
REGISTERED_JSON = os.path.join(PYDATA_DIR, 'registeredplayer.json')
LOG_FILE = os.path.join(BASE_DIR, 'guessbot.log')
BOT_PID_FILE = os.path.join(BASE_DIR, '.bot_pid')


def ensure_dirs():
    os.makedirs(PYDATA_DIR, exist_ok=True)
    os.makedirs(IMAGES_DIR, exist_ok=True)


def load_json(path, default=None):
    try:
        with open(path, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception:
        return default if default is not None else []


def save_json_atomic(path, data):
    tmp = f"{path}.tmp"
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(data, f, indent=4, ensure_ascii=False)
    os.replace(tmp, path)


def slugify(name: str) -> str:
    name = name.strip().lower()
    keep = []
    for c in name:
        if c.isalnum() or c in ('-', '_'):
            keep.append(c)
        elif c.isspace():
            keep.append('_')
    s = ''.join(keep)
    s = s.strip('_')
    if not s:
        s = datetime.now().strftime('%Y%m%d%H%M%S')
    return s


def tail(file_path, lines=200):
    try:
        with open(file_path, 'rb') as f:
            f.seek(0, os.SEEK_END)
            buffer = bytearray()
            pointer = f.tell() - 1
            while pointer >= 0 and lines > 0:
                f.seek(pointer)
                byte = f.read(1)
                if byte == b'\n':
                    lines -= 1
                    if lines == 0:
                        break
                buffer.extend(byte)
                pointer -= 1
            return buffer[::-1].decode(errors='replace')
    except Exception:
        return ''


def is_bot_running():
    if not os.path.exists(BOT_PID_FILE):
        return False
    try:
        with open(BOT_PID_FILE, 'r') as f:
            pid = int(f.read().strip())
        return psutil.pid_exists(pid)
    except Exception:
        return False


def start_bot_process():
    # Choose script based on platform
    if platform.system() == 'Windows':
        # Prefer PowerShell script
        script = os.path.join(BASE_DIR, 'run_game.ps1')
        if os.path.exists(script):
            cmd = ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script]
        else:
            script = os.path.join(BASE_DIR, 'run_game.bat')
            cmd = [script]
        # Start detached
        proc = subprocess.Popen(cmd, creationflags=subprocess.CREATE_NEW_PROCESS_GROUP)
    else:
        script = os.path.join(BASE_DIR, 'run_game.sh')
        cmd = ["bash", script]
        proc = subprocess.Popen(cmd, start_new_session=True)

    pid = proc.pid
    with open(BOT_PID_FILE, 'w') as f:
        f.write(str(pid))
    return pid


def stop_bot_process():
    if not os.path.exists(BOT_PID_FILE):
        return False
    try:
        with open(BOT_PID_FILE, 'r') as f:
            pid = int(f.read().strip())
        if not psutil.pid_exists(pid):
            try:
                os.remove(BOT_PID_FILE)
            except Exception:
                pass
            return False
        p = psutil.Process(pid)
        p.terminate()
        try:
            p.wait(timeout=10)
        except psutil.TimeoutExpired:
            p.kill()
        try:
            os.remove(BOT_PID_FILE)
        except Exception:
            pass
        return True
    except Exception:
        return False


def render_dashboard():
    st.title('Quiz Game — Admin Portal')

    # Stats cards
    players = load_json(REGISTERED_JSON, [])
    images = load_json(IMAGES_JSON, [])

    col1, col2, col3 = st.columns(3)
    col1.metric('Total Players', len(players))
    active = sum(1 for p in players if p.get('score', 0) > 0)
    col2.metric('Active Players', active)
    col3.metric('Total Puzzles', len(images))

    # Leaderboard
    st.subheader('Leaderboard')
    if players:
        sorted_players = sorted(players, key=lambda x: x.get('score', 0), reverse=True)[:10]
        for i, p in enumerate(sorted_players, 1):
            st.write(f"{i}. @{p.get('username','unknown')} — {p.get('score',0)} pts")
    else:
        st.write('No players yet')

    # Bot controls and activity
    st.subheader('Bot Controls & Activity')
    running = is_bot_running()
    st.write('Status:', 'Running' if running else 'Stopped')
    start_col, stop_col = st.columns(2)
    if start_col.button('Start Bot'):
        if running:
            st.warning('Bot already running')
        else:
            pid = start_bot_process()
            st.success(f'Started bot (PID {pid})')
    if stop_col.button('Stop Bot'):
        if not running:
            st.warning('Bot not running')
        else:
            ok = stop_bot_process()
            if ok:
                st.success('Bot stopped')
            else:
                st.error('Failed to stop bot')

    st.subheader('Bot Activity (tail)')
    log_tail = tail(LOG_FILE, lines=200)
    st.code(log_tail)


def render_uploader():
    st.subheader('Upload Image')
    uploaded = st.file_uploader('Drag and drop an image here', type=['png', 'jpg', 'jpeg', 'gif'])
    if uploaded is not None:
        filename = uploaded.name
        name_no_ext, ext = os.path.splitext(filename)
        suggested = slugify(name_no_ext)
        st.image(uploaded)
        new_name = st.text_input('Suggested filename (without extension)', value=suggested)
        if st.button('Save Image'):
            safe_name = slugify(new_name) + ext.lower()
            dest_path = os.path.join(IMAGES_DIR, safe_name)
            # Prevent overwrite
            if os.path.exists(dest_path):
                st.error('File already exists with that name')
            else:
                with open(dest_path, 'wb') as f:
                    f.write(uploaded.getbuffer())
                # Update images json
                images = load_json(IMAGES_JSON, [])
                images.append({
                    'image': safe_name,
                    'title': new_name,
                    'added_at': datetime.now().strftime('%Y-%m-%d %H:%M:%S')
                })
                save_json_atomic(IMAGES_JSON, images)
                st.success(f'Saved {safe_name}')


def main():
    ensure_dirs()
    st.sidebar.title('Admin')
    page = st.sidebar.selectbox('Page', ['Dashboard', 'Upload Image'])
    st.sidebar.markdown('Resource folder: ' + PYDATA_DIR)

    if page == 'Dashboard':
        render_dashboard()
    else:
        render_uploader()


if __name__ == '__main__':
    main()
