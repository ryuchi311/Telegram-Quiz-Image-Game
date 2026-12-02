import React, { useEffect, useState } from 'react';

export default function DashboardTab({ notify, onNavigate }) {
  const [state, setState] = useState(null);
  const [topPlayers, setTopPlayers] = useState([]);

  async function loadDashboard() {
    const [gRes, pRes] = await Promise.all([
      fetch('/api/game/state').then((r) => r.json()).catch(() => ({})),
      fetch('/api/players?sort_by=score&sort_dir=desc&per_page=5&page=1').then((r) => r.json()).catch(() => ({}))
    ]);
    if (gRes.ok) setState(gRes.state);
    if (pRes.players) setTopPlayers(pRes.players);
  }

  useEffect(() => {
    loadDashboard();
    const id = setInterval(loadDashboard, 3000);
    return () => clearInterval(id);
  }, []);

  async function runAction(url, okMsg) {
    const res = await fetch(url, { method: 'POST' });
    const data = await res.json();
    if (data.ok) {
      if (data.state) setState(data.state);
      notify(okMsg || data.msg || 'Done!', 'success');
    } else {
      notify(data.msg || 'Action failed', 'danger');
    }
  }

  return (
    <div>
      {/* Hero Overview Banner */}
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1.25rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.4rem', flexWrap: 'wrap' }}>
            <span className={`pill ${state?.botConnected ? 'green' : ''}`}>
              {state?.botConnected ? `● Telegram Online (@${state.botUsername})` : '○ Telegram Offline'}
            </span>
            <span className="pill">
              {state?.active ? `🎮 Game Active (Round ${state.roundNumber}/${state.totalRounds})` : '⏸ Game Idle'}
            </span>
          </div>
          <h1 style={{ fontSize: '1.55rem', fontWeight: 800, marginBottom: '0.25rem' }}>
            Quiz Game Dashboard
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
            Manage your Telegram picture quiz, upload new puzzles, and track top players from one place.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
          {!state?.active ? (
            <button className="btn btn-success btn-lg" onClick={() => runAction('/api/game/start', 'Game started!')}>
              ▶ Start Game
            </button>
          ) : (
            <>
              <button className="btn btn-primary" onClick={() => runAction('/api/game/next', 'Moved to next puzzle')}>
                ⏭ Next Puzzle
              </button>
              <button className="btn btn-danger-soft" onClick={() => runAction('/api/game/end', 'Game ended')}>
                ⏹ End Game
              </button>
            </>
          )}
          <button className="btn" onClick={() => onNavigate('puzzles')}>
            ➕ Add Puzzle
          </button>
        </div>
      </div>

      {/* 4 Summary Stat Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
        <div className="card" style={{ marginBottom: 0 }}>
          <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Telegram Bot</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, marginTop: '0.35rem', color: state?.botConnected ? 'var(--success)' : 'var(--danger)' }}>
            {state?.botConnected ? 'Connected' : 'Disconnected'}
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
            {state?.botUsername ? `@${state.botUsername}` : 'Check .env token'}
          </div>
        </div>

        <div className="card" style={{ marginBottom: 0 }}>
          <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Total Puzzles</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, marginTop: '0.25rem' }}>{state?.totalPuzzles ?? 0}</div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Ready in library</div>
        </div>

        <div className="card" style={{ marginBottom: 0 }}>
          <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Total Players</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, marginTop: '0.25rem' }}>{state?.totalPlayers ?? 0}</div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Joined via Telegram or Web</div>
        </div>

        <div className="card" style={{ marginBottom: 0 }}>
          <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Current Round</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, marginTop: '0.25rem' }}>
            {state?.active ? `${state.roundNumber} / ${state.totalRounds}` : '—'}
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            {state?.active ? `Worth ${state.potentialPoints} pts` : 'Not running'}
          </div>
        </div>
      </div>

      {/* Live Round + Top 5 Leaderboard */}
      <div className="play-grid">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Live Puzzle Preview</h2>
              <div className="card-subtitle">What players are currently guessing.</div>
            </div>
            <button className="btn btn-sm" onClick={() => onNavigate('play')}>Open Chat View →</button>
          </div>

          {state?.active && state.currentPuzzle ? (
            <div style={{ textAlign: 'center' }}>
              <div className="puzzle-stage" style={{ minHeight: 240 }}>
                <img src={state.currentPuzzle.imageUrl} alt="Active puzzle" style={{ maxHeight: 260 }} />
              </div>
              <div style={{ marginTop: '0.9rem', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                Hints used: <strong>{state.hintsGiven}/{state.maxHints}</strong> · Points left: <strong>{state.potentialPoints}</strong>
              </div>
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'var(--text-muted)', background: 'var(--surface-soft)', borderRadius: 12 }}>
              <div style={{ fontSize: '2rem', marginBottom: '0.4rem' }}>🖼️</div>
              No active round right now. Start a game here or type <code>/start_game</code> in Telegram.
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Top 5 Players</h2>
              <div className="card-subtitle">Live standings</div>
            </div>
            <button className="btn btn-sm" onClick={() => onNavigate('leaderboard')}>View All →</button>
          </div>

          {topPlayers.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--text-muted)' }}>
              No players yet!
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <tbody>
                  {topPlayers.map((p, i) => {
                    const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`;
                    return (
                      <tr key={p.username}>
                        <td style={{ width: 52, fontWeight: 800 }}>{medal}</td>
                        <td style={{ fontWeight: 600 }}>@{p.username}</td>
                        <td style={{ textAlign: 'right' }}><span className="pill">{p.score} pts</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
