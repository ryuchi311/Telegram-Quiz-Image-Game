import React, { useState } from 'react';
import DashboardTab from './components/DashboardTab.jsx';
import PlayTab from './components/PlayTab.jsx';
import PuzzlesTab from './components/PuzzlesTab.jsx';
import LeaderboardTab from './components/LeaderboardTab.jsx';
import SettingsTab from './components/SettingsTab.jsx';

export default function App() {
  const [tab, setTab] = useState('dashboard');
  const [playerName, setPlayerName] = useState(() => localStorage.getItem('quiz_player_name') || '');
  const [toasts, setToasts] = useState([]);
  const [refreshKey, setRefreshKey] = useState(0);

  function notify(message, type = 'info') {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand" onClick={() => setTab('dashboard')}>
            <div className="brand-icon">🎯</div>
            <div>
              <div className="brand-title">Quiz Game Dashboard</div>
              <div className="brand-sub">Telegram Picture Quiz Manager</div>
            </div>
          </div>

          <nav className="nav-tabs">
            <button className={`nav-tab ${tab === 'dashboard' ? 'active' : ''}`} onClick={() => setTab('dashboard')}>
              📊 Dashboard
            </button>
            <button className={`nav-tab ${tab === 'play' ? 'active' : ''}`} onClick={() => setTab('play')}>
              💬 Game Chat
            </button>
            <button className={`nav-tab ${tab === 'puzzles' ? 'active' : ''}`} onClick={() => setTab('puzzles')}>
              🖼️ Puzzles
            </button>
            <button className={`nav-tab ${tab === 'leaderboard' ? 'active' : ''}`} onClick={() => setTab('leaderboard')}>
              🏆 Leaderboard
            </button>
            <button className={`nav-tab ${tab === 'settings' ? 'active' : ''}`} onClick={() => setTab('settings')}>
              ⚙️ Game Rules
            </button>
          </nav>
        </div>
      </header>

      <main className="container">
        {tab === 'dashboard' && <DashboardTab notify={notify} onNavigate={setTab} />}
        {tab === 'play' && (
          <PlayTab
            playerName={playerName}
            setPlayerName={setPlayerName}
            notify={notify}
            onScoreChange={() => setRefreshKey((k) => k + 1)}
          />
        )}
        {tab === 'puzzles' && <PuzzlesTab notify={notify} />}
        {tab === 'leaderboard' && <LeaderboardTab notify={notify} refreshKey={refreshKey} />}
        {tab === 'settings' && <SettingsTab notify={notify} />}
      </main>

      <div className="toast-container">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>
            <span>{t.message}</span>
            <button
              style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', fontSize: '1rem' }}
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </>
  );
}
