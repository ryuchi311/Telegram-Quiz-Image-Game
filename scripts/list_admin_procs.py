import psutil
for p in psutil.process_iter(['pid','name','cmdline']):
    try:
        cmd = ' '.join(p.info.get('cmdline') or [])
        if 'admin_flask.py' in cmd:
            print(p.pid, cmd)
    except Exception:
        pass
