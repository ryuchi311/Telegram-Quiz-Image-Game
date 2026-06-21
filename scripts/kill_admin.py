import psutil
killed=[]
for p in psutil.process_iter(['pid','cmdline']):
    try:
        cmd = ' '.join(p.info.get('cmdline') or [])
        if 'admin_flask.py' in cmd:
            print('Killing', p.pid, cmd)
            p.kill()
            killed.append(p.pid)
    except Exception:
        pass
print('Killed:', killed)
