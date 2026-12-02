import React, { useEffect, useState } from 'react';

export default function LeaderboardTab({ notify, refreshKey }) {
  const [players, setPlayers] = useState([]);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('score');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [backup, setBackup] = useState(null);

  async function loadPlayers(pg = page) {
    const res = await fetch(
      `/api/players?q=${encodeURIComponent(search)}&sort_by=${encodeURIComponent(sortBy)}&sort_dir=desc&page=${pg}&per_page=10`
    );
    const data = await res.json();
    setPlayers(data.players || []);
    setPage(data.page || 1);
    setTotalPages(data.total_pages || 1);
  }

  useEffect(() => {
    loadPlayers(1);
  }, [search, sortBy, refreshKey]);

  async function handleReset() {
    const allRes = await fetch('/api/players?per_page=10000&page=1');
    const allData = await allRes.json();
    setBackup(allData.players || []);

    const res = await fetch('/api/players/reset', { method: 'POST' });
    const data = await res.json();
    if (data.ok) {
      notify('Leaderboard cleared. Click "Undo Clear" if that was a mistake.', 'success');
      loadPlayers(1);
    }
  }

  async function handleUndo() {
    if (!backup) return;
    const res = await fetch('/api/players/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ players: backup })
    });
    const data = await res.json();
    if (data.ok) {
      setBackup(null);
      notify('Leaderboard restored!', 'success');
      loadPlayers(1);
    }
  }

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">Player Leaderboard</h2>
          <div className="card-subtitle">See who has the highest score in your quiz game.</div>
        </div>
        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          {backup && (
            <button className="btn btn-primary" onClick={handleUndo}>↺ Undo Clear</button>
          )}
          <button
            className="btn"
            onClick={() => window.open(`/api/players/export?sort_by=${sortBy}&q=${encodeURIComponent(search)}`, '_blank')}
          >
            📥 Download CSV
          </button>
          <button className="btn btn-danger-soft" onClick={handleReset}>🗑️ Clear Scores</button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
        <input
          type="text"
          placeholder="Find a player..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ flex: 1, minWidth: 200 }}
        />
        <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} style={{ width: 'auto' }}>
          <option value="score">Sort by: Highest Score</option>
          <option value="join_date">Sort by: Date Joined</option>
          <option value="username">Sort by: Name</option>
        </select>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th style={{ width: 80 }}>Rank</th>
              <th>Player</th>
              <th>Score</th>
              <th>Joined</th>
            </tr>
          </thead>
          <tbody>
            {players.length === 0 ? (
              <tr>
                <td colSpan={4} style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-muted)' }}>
                  No players yet. Scores will appear here once people play!
                </td>
              </tr>
            ) : (
              players.map((p, idx) => {
                const rank = (page - 1) * 10 + idx + 1;
                const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`;
                return (
                  <tr key={p.username}>
                    <td style={{ fontWeight: 800 }}>{medal}</td>
                    <td style={{ fontWeight: 600 }}>{p.username}</td>
                    <td><span className="pill">{p.score} pts</span></td>
                    <td style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                      {p.join_date ? p.join_date.split(' ')[0] : '—'}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem' }}>
        <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
          Page <strong>{page}</strong> of <strong>{totalPages}</strong>
        </span>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button className="btn btn-sm" disabled={page <= 1} onClick={() => loadPlayers(page - 1)}>← Previous</button>
          <button className="btn btn-sm" disabled={page >= totalPages} onClick={() => loadPlayers(page + 1)}>Next →</button>
        </div>
      </div>
    </div>
  );
}
