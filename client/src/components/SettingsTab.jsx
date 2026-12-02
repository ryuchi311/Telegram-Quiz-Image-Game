import React, { useEffect, useState } from 'react';

export default function SettingsTab({ notify }) {
  const [form, setForm] = useState({
    POINTS_PER_CORRECT_ANSWER: 5,
    HINT_PENALTY: 1,
    MAX_HINTS: 4,
    NEXT_GAME_DELAY: 10,
    AUTO_NEXT_ENABLED: true,
    AUTHORIZED_ADMINS: ''
  });

  async function loadSettings() {
    const res = await fetch('/api/settings');
    const data = await res.json();
    if (data.ok && data.settings) {
      const s = data.settings;
      setForm({
        POINTS_PER_CORRECT_ANSWER: s.POINTS_PER_CORRECT_ANSWER ?? 5,
        HINT_PENALTY: s.HINT_PENALTY ?? 1,
        MAX_HINTS: s.MAX_HINTS ?? 4,
        NEXT_GAME_DELAY: s.NEXT_GAME_DELAY ?? 10,
        AUTO_NEXT_ENABLED: !!s.AUTO_NEXT_ENABLED,
        AUTHORIZED_ADMINS: (s.AUTHORIZED_ADMINS || []).join(', ')
      });
    }
  }

  useEffect(() => {
    loadSettings();
  }, []);

  async function handleSave() {
    const res = await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form)
    });
    const data = await res.json();
    if (data.ok) notify('Game rules saved!', 'success');
    else notify(data.msg || 'Could not save rules', 'danger');
  }

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">Game Rules & Settings</h2>
          <div className="card-subtitle">Customize points, hints, and automatic rounds.</div>
        </div>
        <div style={{ display: 'flex', gap: '0.6rem' }}>
          <button className="btn" onClick={loadSettings}>↺ Reset</button>
          <button className="btn btn-primary" onClick={handleSave}>💾 Save Rules</button>
        </div>
      </div>

      <div className="settings-section">
        <h3>🎮 Scoring & Hints</h3>
        <div className="settings-grid">
          <div>
            <label className="field-label">Points per Correct Answer</label>
            <input
              type="number"
              min="0"
              value={form.POINTS_PER_CORRECT_ANSWER}
              onChange={(e) => setForm({ ...form, POINTS_PER_CORRECT_ANSWER: e.target.value })}
            />
            <div className="field-help">How many points a player earns for guessing right.</div>
          </div>
          <div>
            <label className="field-label">Hint Cost (Points)</label>
            <input
              type="number"
              min="0"
              value={form.HINT_PENALTY}
              onChange={(e) => setForm({ ...form, HINT_PENALTY: e.target.value })}
            />
            <div className="field-help">Points deducted for each hint used.</div>
          </div>
          <div>
            <label className="field-label">Maximum Hints per Puzzle</label>
            <input
              type="number"
              min="0"
              value={form.MAX_HINTS}
              onChange={(e) => setForm({ ...form, MAX_HINTS: e.target.value })}
            />
            <div className="field-help">Maximum hints players can reveal per round.</div>
          </div>
          <div>
            <label className="field-label">Pause Between Rounds (seconds)</label>
            <input
              type="number"
              min="1"
              value={form.NEXT_GAME_DELAY}
              onChange={(e) => setForm({ ...form, NEXT_GAME_DELAY: e.target.value })}
            />
            <div className="field-help">Wait time before the next puzzle loads automatically.</div>
          </div>
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginTop: '1.15rem', cursor: 'pointer', fontWeight: 600 }}>
          <input
            type="checkbox"
            checked={form.AUTO_NEXT_ENABLED}
            onChange={(e) => setForm({ ...form, AUTO_NEXT_ENABLED: e.target.checked })}
            style={{ width: 18, height: 18, accentColor: 'var(--primary)' }}
          />
          Automatically start the next puzzle after someone wins a round
        </label>
      </div>

      <div className="settings-section">
        <h3>👑 Game Hosts</h3>
        <label className="field-label">Host Names (comma separated)</label>
        <input
          type="text"
          value={form.AUTHORIZED_ADMINS}
          onChange={(e) => setForm({ ...form, AUTHORIZED_ADMINS: e.target.value })}
          placeholder="alice, bob"
        />
      </div>
    </div>
  );
}
