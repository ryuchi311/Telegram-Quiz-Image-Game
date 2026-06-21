import os
import sys
import json
import subprocess
from pathlib import Path
from flask import Flask, request, redirect, url_for, send_from_directory, render_template_string, jsonify
import psutil
import config

ROOT = Path(__file__).parent.resolve()
PYDATA = ROOT / 'Pydata'
IMAGES_DIR = PYDATA / '4images'
IMAGES_JSON = PYDATA / '4images.json'
PID_FILE = ROOT / '.bot_pid'

app = Flask(__name__)


def ensure_dirs():
    IMAGES_DIR.mkdir(parents=True, exist_ok=True)


def load_json(path, default=None):
    try:
        with open(path, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception:
        return default if default is not None else []


def save_json_atomic(path, data):
    tmp = f"{path}.tmp"
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
    os.replace(tmp, path)


def slugify(name: str) -> str:
    s = (name or '').strip().lower()
    keep = []
    for c in s:
        if c.isalnum() or c in ('-', '_'):
            keep.append(c)
        elif c.isspace():
            keep.append('_')
    s = ''.join(keep).strip('_')
    if not s:
        s = str(int(__import__('time').time()))
    return s


def is_bot_running():
    if not PID_FILE.exists():
        return False
    try:
        pid = int(PID_FILE.read_text(encoding='utf-8').strip())
        return psutil.pid_exists(pid)
    except Exception:
        return False


def start_bot():
    if is_bot_running():
        return False, 'already running'
    bot_script = ROOT / 'pyguessinggame.py'
    if not bot_script.exists():
        return False, 'bot script not found'
    cmd = [sys.executable, str(bot_script)]
    try:
        if os.name == 'nt':
            proc = subprocess.Popen(cmd, creationflags=subprocess.CREATE_NEW_PROCESS_GROUP)
        else:
            proc = subprocess.Popen(cmd, start_new_session=True)
        pid = proc.pid
        PID_FILE.write_text(str(pid), encoding='utf-8')
        return True, f'started pid {pid}'
    except Exception as e:
        return False, str(e)


def stop_bot():
    if not PID_FILE.exists():
        return False, 'not running'
    try:
        pid = int(PID_FILE.read_text(encoding='utf-8').strip())
        if not psutil.pid_exists(pid):
            try:
                PID_FILE.unlink()
            except Exception:
                pass
            return False, 'process not found'
        p = psutil.Process(pid)
        p.terminate()
        try:
            p.wait(timeout=10)
        except psutil.TimeoutExpired:
            p.kill()
        try:
            PID_FILE.unlink()
        except Exception:
            pass
        return True, 'stopped'
    except Exception as e:
        return False, str(e)


@app.route('/')
def index():
    ensure_dirs()
    html = r"""
<!doctype html>
<html lang="en">
    <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <title>Quiz Admin — Dashboard</title>
        <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700&display=swap" rel="stylesheet">
        <style>
            :root {
                --bg: #09090b;
                --surface: rgba(255, 255, 255, 0.03);
                --surface-hover: rgba(255, 255, 255, 0.06);
                --border: rgba(255, 255, 255, 0.08);
                --text-main: #f8fafc;
                --text-muted: #94a3b8;
                --accent: #6366f1;
                --accent-hover: #4f46e5;
                --success: #10b981;
                --danger: #ef4444;
                --glow: 0 0 20px rgba(99, 102, 241, 0.08);
                --radius: 12px;
                --font: 'Outfit', sans-serif;
            }
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body { background: var(--bg); color: var(--text-main); font-family: var(--font); line-height: 1.5; min-height: 100vh; overflow-x: hidden; }
            .ambient-glow { position: fixed; top: -20vh; left: -10vw; width: 50vw; height: 50vw; background: radial-gradient(circle, rgba(99,102,241,0.1) 0%, rgba(0,0,0,0) 70%); z-index: -1; pointer-events: none; border-radius: 50%; }
            .ambient-glow-2 { position: fixed; bottom: -20vh; right: -10vw; width: 40vw; height: 40vw; background: radial-gradient(circle, rgba(16,185,129,0.05) 0%, rgba(0,0,0,0) 70%); z-index: -1; pointer-events: none; border-radius: 50%; }
            .container { max-width: 1280px; margin: 0 auto; padding: 2rem; width: 100%; }
            header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 2.5rem; padding-bottom: 1.5rem; border-bottom: 1px solid var(--border); flex-wrap: wrap; gap: 1rem; }
            h1 { font-weight: 600; font-size: 2rem; letter-spacing: -0.02em; background: linear-gradient(90deg, #fff, #94a3b8); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
            header p { color: var(--text-muted); font-size: 0.95rem; margin-top: 0.25rem; }
            .header-actions { display: flex; gap: 0.75rem; align-items: center; flex-wrap: wrap; }
            input, select, button { font-family: inherit; font-size: 0.9rem; }
            input, select { background: rgba(0,0,0,0.2); border: 1px solid var(--border); color: var(--text-main); padding: 0.6rem 1rem; border-radius: 8px; outline: none; transition: all 0.2s; min-width: 0; }
            input:focus, select:focus { border-color: var(--accent); box-shadow: var(--glow); }
            .btn { background: var(--surface); color: var(--text-main); border: 1px solid var(--border); padding: 0.6rem 1.25rem; border-radius: 8px; cursor: pointer; transition: all 0.2s ease; font-weight: 500; display: inline-flex; align-items: center; justify-content: center; gap: 0.5rem; white-space: nowrap; }
            .btn:hover { background: var(--surface-hover); transform: translateY(-1px); }
            .btn:disabled { opacity: 0.5; cursor: not-allowed; transform: none; }
            .btn-primary { background: var(--accent); color: white; border: none; }
            .btn-primary:hover { background: var(--accent-hover); box-shadow: var(--glow); }
            .btn-success { background: var(--success); color: white; border: none; }
            .btn-danger { background: rgba(239, 68, 68, 0.1); color: var(--danger); border-color: rgba(239, 68, 68, 0.2); }
            .btn-danger:hover { background: var(--danger); color: white; }
            .layout-grid { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); gap: 2rem; }
            @media (max-width: 1024px) { .layout-grid { grid-template-columns: 1fr; } }
            .card { background: var(--surface); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); border: 1px solid var(--border); border-radius: var(--radius); padding: 1.5rem; margin-bottom: 1.5rem; box-shadow: 0 8px 32px rgba(0,0,0,0.2); width: 100%; overflow: hidden; }
            .card-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.25rem; }
            h2, h3 { font-size: 1.25rem; font-weight: 500; }
            .dropzone { border: 2px dashed var(--border); border-radius: var(--radius); padding: 3rem 1rem; text-align: center; color: var(--text-muted); cursor: pointer; transition: all 0.2s; background: rgba(0,0,0,0.1); display: flex; flex-direction: column; align-items: center; gap: 0.5rem;}
            .dropzone:hover, .dropzone.dragover { border-color: var(--accent); background: rgba(99,102,241,0.05); color: var(--accent); }
            .upload-row { display: flex; gap: 0.75rem; margin-top: 1.25rem; flex-wrap: wrap; }
            .upload-row input { flex: 1; min-width: 150px; }
            .gallery { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 1.25rem; margin-top: 1.5rem; }
            .item-card { background: rgba(255,255,255,0.01); border: 1px solid var(--border); border-radius: var(--radius); overflow: hidden; transition: all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275); opacity: 0; transform: translateY(20px); display: flex; flex-direction: column; position: relative; }
            .card-checkbox { position: absolute; top: 0.75rem; left: 0.75rem; width: 1.25rem; height: 1.25rem; cursor: pointer; accent-color: var(--danger); z-index: 10; opacity: 0; transition: opacity 0.2s; }
            .item-card:hover .card-checkbox, .card-checkbox:checked { opacity: 1; }
            .item-card.show { opacity: 1; transform: translateY(0); }
            .item-card:hover { transform: translateY(-4px); box-shadow: 0 12px 30px rgba(0,0,0,0.4); border-color: rgba(255,255,255,0.15); background: rgba(255,255,255,0.03); }
            .item-thumb { width: 100%; height: 160px; object-fit: cover; border-bottom: 1px solid var(--border); background: #000; }
            .item-details { padding: 1.25rem; flex: 1; display: flex; flex-direction: column; min-width: 0; }
            .item-title { font-weight: 500; font-size: 1rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; width: 100%; }
            .item-filename { font-size: 0.75rem; color: var(--text-muted); margin-top: 0.25rem; font-family: monospace; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; width: 100%; }
            .item-actions { display: flex; gap: 0.5rem; margin-top: 1rem; margin-top: auto; flex-wrap: wrap;}
            .item-actions input { flex: 1; padding: 0.4rem 0.6rem; font-size: 0.85rem; min-width: 0; }
            .item-actions button { padding: 0.4rem 0.75rem; font-size: 0.85rem; flex-shrink: 0; }
            .stats-box { font-size: 1rem; color: var(--text-muted); line-height: 2; }
            .stats-box strong { color: var(--text-main); font-weight: 600; font-size: 1.1rem; }
            .leaderboard-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 1.25rem; flex-wrap: wrap; gap: 1rem;}
            .leaderboard-controls { display: flex; gap: 0.5rem; flex-wrap: wrap; }
            .leaderboard-controls select { padding: 0.4rem 0.75rem; font-size: 0.85rem; }
            .leaderboard-controls button { padding: 0.4rem 0.75rem; font-size: 0.85rem; }
            .table-container { overflow-x: auto; margin-top: 1rem; background: rgba(0,0,0,0.2); border-radius: 8px; border: 1px solid var(--border); max-width: 100%; }
            table { width: 100%; border-collapse: collapse; text-align: left; font-size: 0.9rem; min-width: 300px; }
            th { padding: 1rem 0.75rem; color: var(--text-muted); font-weight: 500; border-bottom: 1px solid var(--border); cursor: pointer; user-select: none; white-space: nowrap; transition: color 0.2s; }
            th:hover { color: var(--text-main); }
            td { padding: 1rem 0.75rem; border-bottom: 1px solid rgba(255,255,255,0.02); max-width: 120px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            tr:last-child td { border-bottom: none; }
            tr:hover td { background: rgba(255,255,255,0.02); }
            .top-rank td { background: linear-gradient(90deg, rgba(99, 102, 241, 0.05), transparent); }
            .avatar { width: 28px; height: 28px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; font-weight: 600; color: white; font-size: 0.75rem; vertical-align: middle; margin-right: 0.5rem; box-shadow: 0 2px 8px rgba(0,0,0,0.2); flex-shrink: 0; }
            .pagination { display: flex; justify-content: space-between; align-items: center; margin-top: 1.25rem; font-size: 0.85rem; color: var(--text-muted); flex-wrap: wrap; gap: 0.5rem; }
            .pagination-btns { display: flex; gap: 0.5rem; }
            .modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.6); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); display: flex; align-items: center; justify-content: center; z-index: 100; opacity: 0; pointer-events: none; transition: opacity 0.3s; padding: 1rem; }
            .modal-overlay.active { opacity: 1; pointer-events: auto; }
            .modal-content { background: #18181b; border: 1px solid rgba(255,255,255,0.1); border-radius: var(--radius); width: 100%; max-width: 420px; transform: scale(0.95) translateY(20px); transition: all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275); box-shadow: 0 25px 50px -12px rgba(0,0,0,0.7); }
            .modal-overlay.active .modal-content { transform: scale(1) translateY(0); }
            .modal-header { padding: 1.5rem; border-bottom: 1px solid var(--border); font-weight: 500; font-size: 1.2rem; }
            .modal-body { padding: 1.5rem; }
            .modal-body input { width: 100%; padding: 0.75rem 1rem; font-size: 1rem; }
            .modal-footer { padding: 1.25rem 1.5rem; border-top: 1px solid var(--border); display: flex; justify-content: flex-end; gap: 0.75rem; background: rgba(0,0,0,0.2); border-radius: 0 0 var(--radius) var(--radius); flex-wrap: wrap; }
            .toast-container { position: fixed; bottom: 2rem; right: 2rem; z-index: 200; display: flex; flex-direction: column; gap: 0.75rem; max-width: calc(100vw - 4rem); }
            .toast { background: rgba(24, 24, 27, 0.9); backdrop-filter: blur(12px); border: 1px solid var(--border); border-left: 4px solid var(--accent); border-radius: 8px; padding: 1rem 1.25rem; display: flex; justify-content: space-between; align-items: center; gap: 1rem; box-shadow: 0 10px 30px rgba(0,0,0,0.5); min-width: 250px; animation: slideIn 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275); color: #fff; font-size: 0.95rem; }
            .toast.success { border-left-color: var(--success); }
            .toast.danger { border-left-color: var(--danger); }
            .toast-close { background: none; border: none; color: var(--text-muted); cursor: pointer; font-size: 1.2rem; padding: 0; line-height: 1; transition: color 0.2s; flex-shrink: 0; }
            .toast-close:hover { color: #fff; }
            @keyframes slideIn { from { transform: translateX(120%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
            @keyframes slideOut { from { transform: translateX(0); opacity: 1; } to { transform: translateX(120%); opacity: 0; } }
            .toast.closing { animation: slideOut 0.3s ease forwards; }
            .sort-ind { display: inline-block; margin-left: 4px; font-size: 0.7rem; color: var(--accent); }
            ::-webkit-scrollbar { width: 8px; height: 8px; }
            ::-webkit-scrollbar-track { background: transparent; }
            ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.15); border-radius: 4px; }
            ::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,0.25); }
        </style>
        <!-- lightweight inline canvas particles (no external CDN — avoids tracking prevention) -->
    </head>
    <body>
        <div class="ambient-glow"></div>
        <div class="ambient-glow-2"></div>
        <canvas id="particlesCanvas" style="position:fixed; inset:0; width:100%; height:100%; z-index:-2; pointer-events:none;"></canvas>
        <div class="container">
            <header>
                <div>
                    <h1>Dashboard</h1>
                    <p>Overview & quick actions</p>
                </div>
                <div class="header-actions">
                    <button id="bulkDeleteBtn" class="btn btn-danger" style="display: none;">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                        Delete Selected (<span id="bulkDeleteCount">0</span>)
                    </button>
                    <input id="searchInput" placeholder="Search puzzles..." style="flex: 1; min-width: 150px;" />
                    <button id="startBtnTop" class="btn btn-success">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
                        Start Bot
                    </button>
                    <button id="stopBtnTop" class="btn btn-danger">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect></svg>
                        Stop Bot
                    </button>
                </div>
            </header>

            <div class="layout-grid">
                <main>
                    <div class="card">
                        <div class="card-header">
                            <h2>Upload Puzzle</h2>
                        </div>
                        <div id="dropzone" class="dropzone">
                            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="margin-bottom: 10px; color: var(--text-muted);">
                                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>
                            </svg>
                            <div>Click to browse or drag & drop images here</div>
                            <div style="font-size: 0.8rem; margin-top: 0.25rem;">Supports JPG, PNG, GIF</div>
                        </div>
                        <input id="fileInput" type="file" accept="image/*" style="display:none" />
                        <div class="upload-row">
                            <input id="titleInput" placeholder="Optional puzzle title" />
                            <button id="uploadBtn" class="btn btn-primary">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/></svg>
                                Upload
                            </button>
                        </div>
                    </div>
                    <div id="gallery" class="gallery"></div>
                </main>

                <aside>
                    <div class="card">
                        <h3>Overview</h3>
                        <div id="stats" class="stats-box" style="margin-top: 1rem;">Loading...</div>
                    </div>

                    <div class="card">
                        <div class="leaderboard-header">
                            <div>
                                <h3>Leaderboard</h3>
                                <div style="font-size: 0.8rem; color: var(--text-muted); margin-top: 2px;">Top players</div>
                            </div>
                            <div class="leaderboard-controls">
                                <select id="leaderSort">
                                    <option value="score" selected>Score</option>
                                    <option value="join_date">Joined</option>
                                    <option value="username">User</option>
                                </select>
                                <select id="leaderPerPage">
                                    <option>5</option>
                                    <option selected>10</option>
                                    <option>20</option>
                                </select>
                                <button id="leaderExport" class="btn" title="Export CSV">
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>
                                </button>
                                <button id="leaderReset" class="btn btn-danger" title="Reset Leaderboard">
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                                </button>
                            </div>
                        </div>
                        
                        <input id="leaderSearch" placeholder="Filter players..." style="width: 100%; margin-bottom: 0.5rem;" />
                        
                        <div class="table-container">
                            <table>
                                <thead>
                                    <tr>
                                        <th data-sort="#">#</th>
                                        <th data-sort="username">Player <span class="sort-ind"></span></th>
                                        <th data-sort="score">Score <span class="sort-ind"></span></th>
                                        <th data-sort="join_date">Joined <span class="sort-ind"></span></th>
                                    </tr>
                                </thead>
                                <tbody id="leaderList"></tbody>
                            </table>
                        </div>
                        
                        <div class="pagination">
                            <div id="leaderPager">Page <span id="leaderPage">1</span></div>
                            <div class="pagination-btns">
                                <button id="leaderPrev" class="btn">&larr;</button>
                                <button id="leaderNext" class="btn">&rarr;</button>
                            </div>
                        </div>
                    </div>
                    <div class="card">
                        <h3>Settings</h3>
                        <div style="margin-top:1rem; display:flex; flex-direction:column; gap:0.5rem">
                            <label style="font-size:0.9rem; color:var(--text-muted)">Authorized admins (comma separated)</label>
                            <input id="set_admins" placeholder="chicago311,alice,bob" />

                            <div style="display:flex; gap:0.5rem; align-items:center;">
                                <div style="flex:1">
                                    <label style="font-size:0.9rem; color:var(--text-muted)">Points per correct answer</label>
                                    <input id="set_points" type="number" min="0" />
                                </div>
                                <div style="flex:1">
                                    <label style="font-size:0.9rem; color:var(--text-muted)">Hint penalty</label>
                                    <input id="set_penalty" type="number" min="0" />
                                </div>
                            </div>

                            <div style="display:flex; gap:0.5rem; align-items:center;">
                                <div style="flex:1">
                                    <label style="font-size:0.9rem; color:var(--text-muted)">Max hints</label>
                                    <input id="set_maxh" type="number" min="0" />
                                </div>
                                <div style="flex:1">
                                    <label style="font-size:0.9rem; color:var(--text-muted)">Next game delay (s)</label>
                                    <input id="set_delay" type="number" min="1" />
                                </div>
                            </div>

                            <label style="display:flex; gap:0.5rem; align-items:center; margin-top:0.25rem"><input id="set_autonext" type="checkbox" /> <span style="color:var(--text-muted)">Enable auto-next</span></label>

                            <div style="display:flex; gap:0.5rem; margin-top:0.5rem;">
                                <button id="saveSettingsBtn" class="btn btn-primary">Save Settings</button>
                                <button id="reloadSettingsBtn" class="btn">Reload</button>
                            </div>

                            <div style="margin-top:0.75rem">
                                <label style="font-size:0.9rem; color:var(--text-muted)">Use designated chat for bot posts</label>
                                <label style="display:flex; gap:0.5rem; align-items:center; margin-top:0.25rem"><input id="set_usedchat" type="checkbox" /> <span style="color:var(--text-muted)">Enable</span></label>
                                <label style="font-size:0.9rem; color:var(--text-muted); margin-top:0.5rem">Designated chat id</label>
                                <input id="set_chatid" placeholder="-1708240849" />
                                <label style="font-size:0.9rem; color:var(--text-muted); margin-top:0.5rem">Designated chat link (optional)</label>
                                <input id="set_chathere" placeholder="https://t.me/…" />
                            </div>

                            <div id="settingsMsg" style="margin-top:0.5rem; color:var(--text-muted)"></div>
                        </div>
                    </div>
                </aside>
            </div>
        </div>

        <template id="cardTpl">
            <div class="item-card">
                <input type="checkbox" class="card-checkbox" title="Select for deletion" />
                <img class="item-thumb" src="" alt="" loading="lazy" />
                <div class="item-details">
                    <div class="item-title" title=""></div>
                    <div class="item-filename" title=""></div>
                    <div class="item-actions">
                        <input class="title-edit" placeholder="New title..." />
                        <button class="btn rename-btn">Save</button>
                        <button class="btn btn-danger delete-btn" style="padding: 0.4rem; flex-shrink: 0;" title="Delete"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
                    </div>
                </div>
            </div>
        </template>

        <div id="renameModal" class="modal-overlay">
            <div class="modal-content">
                <div class="modal-header">Rename Puzzle</div>
                <div class="modal-body">
                    <input id="modalTitle" placeholder="Enter new title..." autocomplete="off" />
                </div>
                <div class="modal-footer">
                    <button id="modalCancelBtn" class="btn">Cancel</button>
                    <button id="modalSaveBtn" class="btn btn-primary">Save Changes</button>
                </div>
            </div>
        </div>
        <div id="toastContainer" class="toast-container"></div>

        <script>
        async function api(path, opts){ const res = await fetch(path, opts); try { return await res.json(); } catch(e){ return {}; } }

        function showToast(message, type='info'){
            const tc = document.getElementById('toastContainer');
            const id = 't'+Date.now();
            const toastHtml = `<div id="${id}" class="toast ${type}"><div>${message}</div><button class="toast-close">✕</button></div>`;
            tc.insertAdjacentHTML('beforeend', toastHtml);
            const el = document.getElementById(id);
            if(!el) return;
            el.querySelector('.toast-close').addEventListener('click', ()=>{
                el.classList.add('closing');
                setTimeout(()=>el.remove(), 300);
            });
            setTimeout(()=>{
                if(document.getElementById(id)) {
                    el.classList.add('closing');
                    setTimeout(()=>el.remove(), 300);
                }
            }, 4500);
        }

        function updateBulkDeleteBtn() {
            const btn = document.getElementById('bulkDeleteBtn');
            if (window.selectedFiles && window.selectedFiles.size > 0) {
                btn.style.display = 'inline-flex';
                document.getElementById('bulkDeleteCount').textContent = window.selectedFiles.size;
            } else {
                btn.style.display = 'none';
            }
        }

        async function loadImages(q){
            const data = await api('/api/images');
            const gallery = document.getElementById('gallery'); gallery.innerHTML = '';
            const tpl = document.getElementById('cardTpl');
            const filter = (q||'').toLowerCase();
            const reversedImages = data.images.slice().reverse();
            reversedImages.forEach((it, idx)=>{
                const title = it.title || it.file;
                if(filter && !(title.toLowerCase().includes(filter) || it.file.toLowerCase().includes(filter))) return;
                const node = tpl.content.cloneNode(true);
                node.querySelector('img').src = `/images/${it.file}`;
                node.querySelector('img').alt = title;
                node.querySelector('.item-title').textContent = title;
                node.querySelector('.item-title').title = title;
                node.querySelector('.item-filename').textContent = it.file;
                node.querySelector('.item-filename').title = it.file;
                const input = node.querySelector('.title-edit'); input.value = it.title || '';
                const btn = node.querySelector('.rename-btn');
                btn.addEventListener('click', ()=>{ window.currentRenameFile = it.file; document.getElementById('modalTitle').value = input.value || ''; document.getElementById('renameModal').classList.add('active'); document.getElementById('modalTitle').focus(); });
                
                const checkbox = node.querySelector('.card-checkbox');
                checkbox.checked = window.selectedFiles && window.selectedFiles.has(it.file);
                checkbox.addEventListener('change', (e) => {
                    if(!window.selectedFiles) window.selectedFiles = new Set();
                    if(e.target.checked) window.selectedFiles.add(it.file);
                    else window.selectedFiles.delete(it.file);
                    updateBulkDeleteBtn();
                });
                
                const deleteBtn = node.querySelector('.delete-btn');
                deleteBtn.addEventListener('click', async () => {
                    if (!confirm(`Are you sure you want to delete ${it.file}?`)) return;
                    const resp = await api('/api/delete', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({files: [it.file]}) });
                    if (resp.ok) {
                        showToast(`Deleted ${it.file}`, 'success');
                        if(window.selectedFiles) window.selectedFiles.delete(it.file);
                        updateBulkDeleteBtn();
                        loadImages();
                    } else showToast(resp.msg || 'Delete failed', 'danger');
                });

                const card = node.querySelector('.item-card'); setTimeout(()=>card.classList.add('show'), 40 + (idx*20));
                gallery.appendChild(node);
            });
            const statusColor = data.running ? 'var(--success)' : 'var(--danger)';
            document.getElementById('stats').innerHTML = `<div style="display:flex; justify-content:space-between"><span>Bot Status</span> <strong style="color: ${statusColor}; display:flex; align-items:center; gap:0.4rem"><span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:${statusColor}; box-shadow: 0 0 8px ${statusColor}"></span>${data.running? 'Running':'Stopped'}</strong></div><div style="display:flex; justify-content:space-between; margin-top:0.5rem"><span>Total Puzzles</span> <strong>${data.total_images}</strong></div><div style="display:flex; justify-content:space-between; margin-top:0.5rem"><span>Total Players</span> <strong>${data.total_players}</strong></div>`;
            loadPlayers();
        }

        let leaderState = {page:1, sortDir:'desc', backup: null};
        async function loadPlayers(page){
            const sortBy = document.getElementById('leaderSort').value;
            const sortDir = leaderState.sortDir || 'desc';
            const per = parseInt(document.getElementById('leaderPerPage').value || '10',10);
            const q = document.getElementById('leaderSearch').value || '';
            const pg = page || leaderState.page || 1;
            const res = await api(`/api/players?sort_by=${encodeURIComponent(sortBy)}&sort_dir=${encodeURIComponent(sortDir)}&per_page=${per}&page=${pg}&q=${encodeURIComponent(q)}`);
            const list = document.getElementById('leaderList');
            const pageEl = document.getElementById('leaderPage');
            if(!res || !Array.isArray(res.players)) { list.innerHTML = '<tr><td colspan="4" style="text-align:center; padding:2rem; color:var(--text-muted)">No players found</td></tr>'; return; }
            list.innerHTML = '';
            res.players.forEach((p, idx)=>{
                const tr = document.createElement('tr');
                const rank = (res.page-1)*res.per_page + idx + 1;
                const initials = (p.username||'').split(/[._\-\s]/).filter(Boolean).map(s=>s[0]).slice(0,2).join('').toUpperCase() || '?';
                const avatarColor = ['#ef4444','#f97316','#fb923c','#f59e0b','#84cc16','#06b6d4','#60a5fa'][rank % 7];
                const topCls = rank <= 3 ? 'top-rank' : '';
                tr.className = topCls;
                tr.innerHTML = `<td>${rank}</td><td title="${p.username||'Unknown'}" style="font-weight:500; max-width:120px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${p.username||'Unknown'}</td><td style="font-weight:600; color:var(--accent)">${p.score}</td><td style="color:var(--text-muted); font-size:0.8rem">${p.join_date ? p.join_date.split(' ')[0] : '-'}</td>`;
                list.appendChild(tr);
            });
            document.querySelectorAll('[data-sort]').forEach(th=>{
                const key = th.getAttribute('data-sort');
                const span = th.querySelector('.sort-ind');
                if(!span) return;
                span.textContent = '';
                if(document.getElementById('leaderSort').value === key){
                    span.textContent = leaderState.sortDir === 'desc' ? '▾' : '▴';
                }
            });
            leaderState.page = res.page || pg;
            pageEl.textContent = leaderState.page;
            document.getElementById('leaderPrev').disabled = leaderState.page <= 1;
            document.getElementById('leaderNext').disabled = (res.total_pages && leaderState.page >= res.total_pages);
        }

        document.addEventListener('DOMContentLoaded', ()=>{
            window.selectedFiles = new Set();
            document.getElementById('bulkDeleteBtn').addEventListener('click', async () => {
                if (!window.selectedFiles || window.selectedFiles.size === 0) return;
                if (!confirm(`Are you sure you want to delete ${window.selectedFiles.size} selected files?`)) return;
                const filesArr = Array.from(window.selectedFiles);
                const resp = await api('/api/delete', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({files: filesArr}) });
                if (resp.ok) {
                    showToast(`Deleted ${filesArr.length} files`, 'success');
                    window.selectedFiles.clear();
                    updateBulkDeleteBtn();
                    loadImages();
                } else {
                    showToast(resp.msg || 'Bulk delete failed', 'danger');
                }
            });

            document.getElementById('leaderSort').addEventListener('change', ()=> loadPlayers(1));
            document.getElementById('leaderPerPage').addEventListener('change', ()=> loadPlayers(1));
            document.getElementById('leaderSearch').addEventListener('input', ()=> loadPlayers(1));
            document.getElementById('leaderPrev').addEventListener('click', ()=> { if(leaderState.page>1) loadPlayers(leaderState.page-1); });
            document.getElementById('leaderNext').addEventListener('click', ()=> { loadPlayers(leaderState.page+1); });
            document.querySelectorAll('[data-sort]').forEach(th=>{
                th.addEventListener('click', ()=>{
                    const key = th.getAttribute('data-sort');
                    if(key==='#') return;
                    if(document.getElementById('leaderSort').value === key){
                        leaderState.sortDir = leaderState.sortDir === 'desc' ? 'asc' : 'desc';
                    } else {
                        leaderState.sortDir = 'desc';
                        document.getElementById('leaderSort').value = key;
                    }
                    loadPlayers(1);
                });
            });
            document.getElementById('leaderExport').addEventListener('click', ()=>{
                const sortBy = document.getElementById('leaderSort').value;
                const q = document.getElementById('leaderSearch').value || '';
                const sortDir = leaderState.sortDir || 'desc';
                window.open(`/api/players/export?sort_by=${encodeURIComponent(sortBy)}&sort_dir=${encodeURIComponent(sortDir)}&q=${encodeURIComponent(q)}`,'_blank');
            });
            document.getElementById('leaderReset').addEventListener('click', async ()=>{
                if(!confirm('Are you sure you want to completely clear the leaderboard?')) return;
                const full = await api('/api/players?per_page=10000&page=1');
                leaderState.backup = full.players || [];
                const r = await fetch('/api/players/reset',{method:'POST'}); const j = await r.json();
                if(j.ok){
                    const tc = document.getElementById('toastContainer');
                    const toastId = 'undo'+Date.now();
                    tc.insertAdjacentHTML('beforeend', `<div id="${toastId}" class="toast success" style="align-items:center; flex-wrap:wrap;"><div>Leaderboard reset.</div><div style="display:flex;gap:0.5rem"><button id="undoBtn_${toastId}" class="btn" style="padding:0.3rem 0.6rem;font-size:0.8rem">Undo</button><button class="toast-close">✕</button></div></div>`);
                    const toastEl = document.getElementById(toastId);
                    document.getElementById(`undoBtn_${toastId}`).addEventListener('click', async ()=>{
                        const rr = await fetch('/api/players/restore',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({players: leaderState.backup})});
                        const jj = await rr.json();
                        if(jj.ok){ showToast('Restored successfully','success'); loadPlayers(1); toastEl.remove(); leaderState.backup = null; } else showToast('Restore failed','danger');
                    });
                    toastEl.querySelector('.toast-close').addEventListener('click', ()=>{ toastEl.classList.add('closing'); setTimeout(()=>toastEl.remove(),300); });
                    loadPlayers(1);
                } else showToast(j.msg||'Reset failed','danger');
            });
        });

        document.addEventListener('DOMContentLoaded', ()=>{
            loadImages();
            const drop = document.getElementById('dropzone');
            const fileInput = document.getElementById('fileInput');
            const titleInput = document.getElementById('titleInput');
            const uploadBtn = document.getElementById('uploadBtn');

            drop.addEventListener('click', ()=>fileInput.click());
            drop.addEventListener('dragover', e=>{ e.preventDefault(); drop.classList.add('dragover'); });
            drop.addEventListener('dragleave', e=>{ drop.classList.remove('dragover'); });
            drop.addEventListener('drop', e=>{ e.preventDefault(); drop.classList.remove('dragover'); fileInput.files = e.dataTransfer.files; if(fileInput.files[0] && !titleInput.value) titleInput.value = fileInput.files[0].name.replace(/\.[^/.]+$/, ''); });

            fileInput.addEventListener('change', ()=>{ if(!titleInput.value && fileInput.files[0]) titleInput.value = fileInput.files[0].name.replace(/\.[^/.]+$/, ''); });

            uploadBtn.addEventListener('click', async ()=>{
                if(!fileInput.files.length){ showToast('Please select a file first','danger'); return; }
                const fd = new FormData(); fd.append('image', fileInput.files[0]); fd.append('title', titleInput.value||'');
                const btnOriginal = uploadBtn.innerHTML; uploadBtn.innerHTML = 'Uploading...'; uploadBtn.disabled = true;
                const resp = await fetch('/api/upload',{method:'POST',body:fd}); const j = await resp.json();
                uploadBtn.innerHTML = btnOriginal; uploadBtn.disabled = false;
                if(j.ok){ showToast('Successfully uploaded '+j.file,'success'); fileInput.value=''; titleInput.value=''; loadImages(); } else showToast(j.msg || 'Upload failed','danger');
            });

            document.getElementById('startBtnTop').addEventListener('click', async ()=>{ const btn=document.getElementById('startBtnTop'); const og=btn.innerHTML; btn.innerHTML='Starting...'; btn.disabled=true; const r=await api('/api/start',{method:'POST'}); showToast(r.msg||JSON.stringify(r), r.ok?'success':'danger'); btn.innerHTML=og; btn.disabled=false; loadImages(); });
            document.getElementById('stopBtnTop').addEventListener('click', async ()=>{ const btn=document.getElementById('stopBtnTop'); const og=btn.innerHTML; btn.innerHTML='Stopping...'; btn.disabled=true; const r=await api('/api/stop',{method:'POST'}); showToast(r.msg||JSON.stringify(r), r.ok?'success':'danger'); btn.innerHTML=og; btn.disabled=false; loadImages(); });

            document.getElementById('modalSaveBtn')?.addEventListener('click', async ()=>{
                const newTitle = document.getElementById('modalTitle').value; const file = window.currentRenameFile;
                if(!file){ showToast('Missing file','danger'); return; }
                const resp = await api('/api/rename',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({file:file,new_title:newTitle})});
                if(resp.ok){ showToast('Renamed successfully','success'); loadImages(); } else showToast(resp.msg||'Rename failed','danger');
                document.getElementById('renameModal').classList.remove('active');
            });
            document.getElementById('modalCancelBtn').addEventListener('click', ()=> document.getElementById('renameModal').classList.remove('active'));

            document.getElementById('searchInput').addEventListener('input', (e)=> loadImages(e.target.value));
        });

            // Settings load/save for integrated card
            document.addEventListener('DOMContentLoaded', ()=>{
                async function loadSettings(){
                    const r = await api('/api/settings');
                    if(!r || !r.ok) return;
                    const s = r.settings || {};
                    document.getElementById('set_admins').value = (s.AUTHORIZED_ADMINS || []).join(',');
                    document.getElementById('set_points').value = s.POINTS_PER_CORRECT_ANSWER || '';
                    document.getElementById('set_penalty').value = s.HINT_PENALTY || '';
                    document.getElementById('set_maxh').value = s.MAX_HINTS || '';
                    document.getElementById('set_delay').value = s.NEXT_GAME_DELAY || '';
                    document.getElementById('set_autonext').checked = !!s.AUTO_NEXT_ENABLED;
                    document.getElementById('set_usedchat').checked = !!s.USE_DESIGNATED_CHAT;
                    document.getElementById('set_chatid').value = s.CHAT_ID || '';
                    document.getElementById('set_chathere').value = s.CHAT_HERE || '';
                }

                async function saveSettings(){
                    const admins = document.getElementById('set_admins').value || '';
                    const points = parseInt(document.getElementById('set_points').value || '0', 10);
                    const penalty = parseInt(document.getElementById('set_penalty').value || '0', 10);
                    const maxh = parseInt(document.getElementById('set_maxh').value || '0', 10);
                    const delay = parseInt(document.getElementById('set_delay').value || '60', 10);
                    const autonext = !!document.getElementById('set_autonext').checked;
                    const usedchat = !!document.getElementById('set_usedchat').checked;
                    const chatidVal = document.getElementById('set_chatid').value.trim();
                    const chathereVal = document.getElementById('set_chathere').value.trim();

                    // Basic validation
                    const msgEl = document.getElementById('settingsMsg');
                    if(points < 0 || penalty < 0 || maxh < 0 || delay < 1){ msgEl.textContent = 'Invalid numeric values'; return; }
                    if(usedchat && !chatidVal){ msgEl.textContent = 'Designated chat id is required when enabled'; return; }

                    const payload = {
                        AUTHORIZED_ADMINS: admins,
                        POINTS_PER_CORRECT_ANSWER: points,
                        HINT_PENALTY: penalty,
                        MAX_HINTS: maxh,
                        NEXT_GAME_DELAY: delay,
                        AUTO_NEXT_ENABLED: autonext,
                        USE_DESIGNATED_CHAT: usedchat,
                        CHAT_ID: chatidVal ? parseInt(chatidVal,10) : null,
                        CHAT_HERE: chathereVal
                    };

                    const res = await fetch('/api/settings', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(payload)});
                    const j = await res.json().catch(()=>({ok:false}));
                    if(j && j.ok){ showToast('Settings saved','success'); msgEl.textContent = ''; } else { showToast('Failed saving settings','danger'); msgEl.textContent = j.msg || 'Save failed'; }
                }

                document.getElementById('saveSettingsBtn')?.addEventListener('click', saveSettings);
                document.getElementById('reloadSettingsBtn')?.addEventListener('click', loadSettings);
                // initial load
                loadSettings();
            });

            // Inline canvas particle background (no external deps)
            (function(){
                const canvas = document.getElementById('particlesCanvas');
                if(!canvas) return;
                const ctx = canvas.getContext('2d');
                let w=0,h=0, DPR = Math.max(1, window.devicePixelRatio || 1);
                function resize(){ w = canvas.clientWidth || window.innerWidth; h = canvas.clientHeight || window.innerHeight; canvas.width = Math.floor(w * DPR); canvas.height = Math.floor(h * DPR); ctx.setTransform(DPR,0,0,DPR,0,0); }
                window.addEventListener('resize', resize); resize(); setTimeout(resize, 80);

                // Configurable options
                const cfg = { count: 80, colors: ['#60a5fa','#7c3aed','#06b6d4','#34d399'], maxSize: 4.0, linkDist: 140, linkOpacity: 0.06, speed: 0.6, hoverRepulse: true, repulseDist: 110 };

                // create particles
                const particles = [];
                function rand(min,max){ return min + Math.random()*(max-min); }
                for(let i=0;i<cfg.count;i++) particles.push({ x: rand(0,w), y: rand(0,h), vx: rand(-cfg.speed,cfg.speed), vy: rand(-cfg.speed,cfg.speed), r: rand(0.8,cfg.maxSize), c: cfg.colors[i % cfg.colors.length], o: rand(0.03,0.08) });

                let mouse = {x:-9999,y:-9999,active:false};
                window.addEventListener('pointermove', (e)=>{ const rect=canvas.getBoundingClientRect(); mouse.x = e.clientX - rect.left; mouse.y = e.clientY - rect.top; });
                window.addEventListener('pointerleave', ()=>{ mouse.x = -9999; mouse.y = -9999; });

                function step(){
                    ctx.clearRect(0,0,w,h);
                    // move and draw
                    for(let p of particles){
                        p.x += p.vx; p.y += p.vy;
                        if(p.x < -10) p.x = w + 10; if(p.x > w+10) p.x = -10;
                        if(p.y < -10) p.y = h + 10; if(p.y > h+10) p.y = -10;

                        // hover repulse
                        if(cfg.hoverRepulse && mouse.x > -9000){ const dx = p.x - mouse.x, dy = p.y - mouse.y, d2 = dx*dx+dy*dy; if(d2 < cfg.repulseDist*cfg.repulseDist){ const k = 0.02; p.vx += (dx/Math.sqrt(d2||1))*k; p.vy += (dy/Math.sqrt(d2||1))*k; } }

                        // draw particle
                        ctx.beginPath(); ctx.fillStyle = p.c; ctx.globalAlpha = p.o; ctx.arc(p.x, p.y, p.r, 0, Math.PI*2); ctx.fill();
                    }

                    // draw links
                    for(let i=0;i<particles.length;i++){
                        for(let j=i+1;j<particles.length;j++){
                            const a = particles[i], b = particles[j];
                            const dx = a.x - b.x, dy = a.y - b.y; const d2 = dx*dx + dy*dy;
                            if(d2 < cfg.linkDist*cfg.linkDist){ const alpha = cfg.linkOpacity * (1 - Math.sqrt(d2)/(cfg.linkDist)); ctx.beginPath(); ctx.strokeStyle = '#6b7280'; ctx.globalAlpha = alpha; ctx.lineWidth = 1; ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke(); }
                        }
                    }

                    ctx.globalAlpha = 1;
                    requestAnimationFrame(step);
                }
                requestAnimationFrame(step);
            })();
        </script>
    </body>
</html>
"""
    return render_template_string(html)


@app.route('/images/<path:filename>')
def serve_image(filename):
    return send_from_directory(str(IMAGES_DIR), filename)


@app.route('/api/images')
def api_images():
    ensure_dirs()
    raw = load_json(IMAGES_JSON)
    if not isinstance(raw, list):
        raw = []
    images = []
    for item in raw:
        if not isinstance(item, dict):
            continue
        file = item.get('image') or item.get('file')
        if not file:
            continue
        title = item.get('title') or Path(file).stem
        images.append({'file': file, 'title': title})
    players = []
    reg_file = PYDATA / 'registeredplayer.json'
    if reg_file.exists():
        try:
            players = json.loads(reg_file.read_text(encoding='utf-8'))
        except Exception:
            players = []
    return jsonify({'images': images, 'total_images': len(images), 'total_players': len(players), 'running': is_bot_running()})


@app.route('/api/players')
def api_players():
    reg_file = PYDATA / 'registeredplayer.json'
    players = []
    if reg_file.exists():
        try:
            players = json.loads(reg_file.read_text(encoding='utf-8'))
        except Exception:
            players = []
    out = []
    for p in players:
        try:
            out.append({'username': p.get('username'), 'full_name': p.get('full_name'), 'score': int(p.get('score') or 0), 'join_date': p.get('join_date')})
        except Exception:
            continue

    # Filtering
    q = (request.args.get('q') or '').strip().lower()
    if q:
        out = [x for x in out if (x.get('username') or '').lower().find(q) != -1 or (x.get('full_name') or '').lower().find(q) != -1]

    # Sorting
    sort_by = request.args.get('sort_by') or 'score'
    sort_dir = (request.args.get('sort_dir') or 'desc').lower()
    reverse = True if sort_dir == 'desc' else False
    if sort_by == 'join_date':
        out.sort(key=lambda x: x.get('join_date') or '', reverse=reverse)
    else:
        out.sort(key=lambda x: x.get(sort_by, 0) if isinstance(x.get(sort_by), (int,float)) else (x.get(sort_by) or ''), reverse=reverse)

    # Pagination
    try:
        per_page = int(request.args.get('per_page') or 10)
    except Exception:
        per_page = 10
    try:
        page = int(request.args.get('page') or 1)
    except Exception:
        page = 1
    total = len(out)
    total_pages = max(1, (total + per_page - 1) // per_page)
    if page < 1: page = 1
    if page > total_pages: page = total_pages
    start = (page - 1) * per_page
    end = start + per_page
    page_items = out[start:end]
    return jsonify({'players': page_items, 'total': total, 'page': page, 'per_page': per_page, 'total_pages': total_pages})


@app.route('/api/players/export')
def api_players_export():
    # reuse api_players filtering/sorting logic by building args
    res = api_players()
    data = res.get_json() if hasattr(res, 'get_json') else {}
    players = data.get('players', [])
    # build CSV
    import io, csv
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(['username','full_name','score','join_date'])
    for p in players:
        w.writerow([p.get('username') or '', p.get('full_name') or '', p.get('score') or 0, p.get('join_date') or ''])
    out = buf.getvalue()
    return app.response_class(out, mimetype='text/csv', headers={"Content-Disposition": "attachment; filename=players.csv"})


@app.route('/api/players/reset', methods=['POST'])
def api_players_reset():
    reg_file = PYDATA / 'registeredplayer.json'
    try:
        save_json_atomic(reg_file, [])
        return jsonify({'ok': True})
    except Exception as e:
        return jsonify({'ok': False, 'msg': str(e)})


@app.route('/api/players/restore', methods=['POST'])
def api_players_restore():
    data = request.get_json(silent=True) or {}
    players = data.get('players')
    if players is None:
        return jsonify({'ok': False, 'msg': 'No players provided'})
    reg_file = PYDATA / 'registeredplayer.json'
    try:
        save_json_atomic(reg_file, players)
        return jsonify({'ok': True})
    except Exception as e:
        return jsonify({'ok': False, 'msg': str(e)})


@app.route('/api/upload', methods=['POST'])
def api_upload():
    ensure_dirs()
    f = request.files.get('image')
    title = request.form.get('title') or ''
    if not f:
        return jsonify({'ok': False, 'msg': 'No file provided'})
    name = slugify(title or f.filename)
    ext = Path(f.filename).suffix or '.jpg'
    filename = f"{name}{ext}"
    dest = IMAGES_DIR / filename
    counter = 1
    while dest.exists():
        filename = f"{name}_{counter}{ext}"
        dest = IMAGES_DIR / filename
        counter += 1
    f.save(str(dest))
    images = load_json(IMAGES_JSON)
    if not isinstance(images, list):
        images = []
    entry = {"image": filename}
    if title and title.strip():
        entry['title'] = title.strip()
    images.append(entry)
    save_json_atomic(IMAGES_JSON, images)
    return jsonify({'ok': True, 'file': filename})


@app.route('/api/rename', methods=['POST'])
def api_rename():
    data = request.get_json(silent=True) or {}
    file = data.get('file')
    new_title = data.get('new_title','')
    if not file:
        return jsonify({'ok': False, 'msg': 'No file specified'})
    images = load_json(IMAGES_JSON)
    if not isinstance(images, list):
        images = []
    changed = False
    for entry in images:
        if not isinstance(entry, dict):
            continue
        if entry.get('image') == file or entry.get('file') == file:
            if new_title.strip():
                entry['title'] = new_title.strip()
            else:
                entry.pop('title', None)
            changed = True
            break
    if changed:
        save_json_atomic(IMAGES_JSON, images)
        return jsonify({'ok': True, 'msg': f'Renamed {file}'})
    return jsonify({'ok': False, 'msg': 'File not found'})


@app.route('/api/delete', methods=['POST'])
def api_delete():
    data = request.get_json(silent=True) or {}
    files_to_delete = data.get('files', [])
    if not files_to_delete:
        return jsonify({'ok': False, 'msg': 'No files specified'})
    if not isinstance(files_to_delete, list):
        files_to_delete = [files_to_delete]
    
    images = load_json(IMAGES_JSON)
    if not isinstance(images, list):
        images = []
        
    original_count = len(images)
    images = [entry for entry in images if isinstance(entry, dict) and entry.get('image') not in files_to_delete and entry.get('file') not in files_to_delete]
    
    deleted_count = original_count - len(images)
    if deleted_count > 0:
        save_json_atomic(IMAGES_JSON, images)
        
    for file in files_to_delete:
        dest = IMAGES_DIR / file
        if dest.exists():
            try:
                dest.unlink()
            except Exception:
                pass
                
    return jsonify({'ok': True, 'msg': f'Deleted {len(files_to_delete)} files'})


@app.route('/api/start', methods=['POST'])
def api_start():
    ok, msg = start_bot()
    return jsonify({'ok': ok, 'msg': msg})


@app.route('/api/stop', methods=['POST'])
def api_stop():
    ok, msg = stop_bot()
    return jsonify({'ok': ok, 'msg': msg})


@app.route('/api/settings', methods=['GET', 'POST'])
def api_settings():
    try:
        if request.method == 'GET':
            s = config.load_settings()
            return jsonify({'ok': True, 'settings': s})

        data = request.get_json(silent=True) or {}
        # Only accept allowed keys
        allowed = ['AUTHORIZED_ADMINS','POINTS_PER_CORRECT_ANSWER','HINT_PENALTY','MAX_HINTS','AUTO_NEXT_ENABLED','NEXT_GAME_DELAY','USE_DESIGNATED_CHAT','CHAT_ID','CHAT_HERE']
        new = {}
        for k in allowed:
            if k in data:
                new[k] = data[k]

        # Normalize admin list if provided as comma/string
        if 'AUTHORIZED_ADMINS' in new and isinstance(new['AUTHORIZED_ADMINS'], str):
            new['AUTHORIZED_ADMINS'] = [x.strip() for x in new['AUTHORIZED_ADMINS'].split(',') if x.strip()]

        # Coerce numeric/bool types
        if 'POINTS_PER_CORRECT_ANSWER' in new:
            new['POINTS_PER_CORRECT_ANSWER'] = int(new['POINTS_PER_CORRECT_ANSWER'])
        if 'HINT_PENALTY' in new:
            new['HINT_PENALTY'] = int(new['HINT_PENALTY'])
        if 'MAX_HINTS' in new:
            new['MAX_HINTS'] = int(new['MAX_HINTS'])
        if 'NEXT_GAME_DELAY' in new:
            new['NEXT_GAME_DELAY'] = int(new['NEXT_GAME_DELAY'])
        if 'AUTO_NEXT_ENABLED' in new:
            new['AUTO_NEXT_ENABLED'] = bool(new['AUTO_NEXT_ENABLED'])
        if 'USE_DESIGNATED_CHAT' in new:
            new['USE_DESIGNATED_CHAT'] = bool(new['USE_DESIGNATED_CHAT'])
        if 'CHAT_ID' in new:
            try:
                new['CHAT_ID'] = int(new['CHAT_ID']) if new['CHAT_ID'] is not None and new['CHAT_ID'] != '' else None
            except Exception:
                new['CHAT_ID'] = None
        if 'CHAT_HERE' in new:
            new['CHAT_HERE'] = str(new['CHAT_HERE']) if new['CHAT_HERE'] is not None else ''

        config.save_settings(new)
        return jsonify({'ok': True, 'settings': config.load_settings()})
    except Exception as e:
        return jsonify({'ok': False, 'msg': str(e)})


@app.route('/settings')
def settings_page():
    # Simple settings page that calls /api/settings
    html = r'''
<html><head><title>Settings</title></head><body style="background:#0b0b0d;color:#fff;font-family:sans-serif;padding:20px">
<h2>Bot Settings</h2>
<form id="sform">
  <label>Authorized admins (comma separated)</label><br>
  <input id="admins" style="width:400px" /><br>
  <label>Points per correct answer</label><br>
  <input id="points" type="number" /><br>
  <label>Hint penalty</label><br>
  <input id="penalty" type="number" /><br>
  <label>Max hints</label><br>
  <input id="maxh" type="number" /><br>
  <label>Auto next enabled</label>
  <input id="autonext" type="checkbox" /><br>
  <label>Next game delay (seconds)</label><br>
  <input id="delay" type="number" /><br><br>
  <button type="button" onclick="save()">Save</button>
</form>
<div id="msg"></div>
<script>
async function load(){ const r=await fetch('/api/settings'); const j=await r.json(); if(j.ok){ const s=j.settings; document.getElementById('admins').value=(s.AUTHORIZED_ADMINS||[]).join(','); document.getElementById('points').value=s.POINTS_PER_CORRECT_ANSWER; document.getElementById('penalty').value=s.HINT_PENALTY; document.getElementById('maxh').value=s.MAX_HINTS; document.getElementById('autonext').checked=!!s.AUTO_NEXT_ENABLED; document.getElementById('delay').value=s.NEXT_GAME_DELAY; } }
async function save(){ const payload={AUTHORIZED_ADMINS:document.getElementById('admins').value, POINTS_PER_CORRECT_ANSWER:document.getElementById('points').value, HINT_PENALTY:document.getElementById('penalty').value, MAX_HINTS:document.getElementById('maxh').value, AUTO_NEXT_ENABLED:document.getElementById('autonext').checked, NEXT_GAME_DELAY:document.getElementById('delay').value}; const r=await fetch('/api/settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}); const j=await r.json(); document.getElementById('msg').textContent = j.ok ? 'Saved' : ('Error: '+(j.msg||'unknown')); }
load();
</script>
</body></html>
'''
    return render_template_string(html)


if __name__ == '__main__':
    ensure_dirs()
    app.run(host='0.0.0.0', port=8000)
