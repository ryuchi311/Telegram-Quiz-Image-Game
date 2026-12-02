import React, { useEffect, useRef, useState } from 'react';

export default function PlayTab({ playerName, setPlayerName, notify, onScoreChange }) {
  const [nameInput, setNameInput] = useState(playerName || '');
  const [gameState, setGameState] = useState(null);
  const [text, setText] = useState('');
  const [countdown, setCountdown] = useState(null);
  const feedEndRef = useRef(null);

  async function fetchState() {
    const res = await fetch('/api/game/state');
    const data = await res.json();
    if (data.ok) setGameState(data.state);
  }

  useEffect(() => {
    fetchState();
    const id = setInterval(fetchState, 2000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [gameState?.messages?.length]);

  useEffect(() => {
    if (!gameState?.nextRoundAt) {
      setCountdown(null);
      return;
    }
    const tick = () => {
      const secs = Math.max(0, Math.ceil((gameState.nextRoundAt - Date.now()) / 1000));
      setCountdown(secs);
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [gameState?.nextRoundAt]);

  async function handleJoin(e) {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) return notify('Please type your name to join!', 'danger');
    const res = await fetch('/api/game/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: trimmed })
    });
    const data = await res.json();
    if (data.ok) {
      localStorage.setItem('quiz_player_name', data.player.username);
      setPlayerName(data.player.username);
      notify(`Joined as @${data.player.username}!`, 'success');
      fetchState();
      onScoreChange?.();
    }
  }

  async function handleStart() {
    const res = await fetch('/api/game/start', { method: 'POST' });
    const data = await res.json();
    if (data.ok) setGameState(data.state);
    else notify(data.msg || 'Could not start game', 'danger');
  }

  async function handleNext() {
    const res = await fetch('/api/game/next', { method: 'POST' });
    const data = await res.json();
    if (data.ok) setGameState(data.state);
  }

  async function handleEnd() {
    const res = await fetch('/api/game/end', { method: 'POST' });
    const data = await res.json();
    if (data.ok) setGameState(data.state);
  }

  async function handleHint() {
    const res = await fetch('/api/game/hint', { method: 'POST' });
    const data = await res.json();
    if (data.ok) setGameState(data.state);
    else notify(data.msg || 'No more hints', 'danger');
  }

  async function handleSend(e) {
    e.preventDefault();
    const msg = text.trim();
    if (!msg) return;
    if (!playerName) return notify('Enter your name first to chat & play!', 'danger');
    setText('');

    // Support Telegram-style slash commands right in the chat box
    const lower = msg.toLowerCase();
    if (lower === '/hint') return handleHint();
    if (lower === '/start_game' || lower === '/start') return handleStart();
    if (lower === '/next_game' || lower === '/next') return handleNext();
    if (lower === '/end_game' || lower === '/end') return handleEnd();

    const res = await fetch('/api/game/guess', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: playerName, guess: msg })
    });
    const data = await res.json();
    if (data.ok) {
      if (data.state) setGameState(data.state);
      if (data.correct) {
        notify(`🎉 Correct! +${data.winner.pointsEarned} pts!`, 'success');
        onScoreChange?.();
      }
    }
  }

  const messages = gameState?.messages || [];

  return (
    <div className="tg-shell">
      {/* Telegram Group Header */}
      <div className="tg-header">
        <div className="tg-group-info">
          <div className="tg-avatar">🎯</div>
          <div>
            <div className="tg-group-name">Quiz Image Game Chat</div>
            <div className="tg-group-sub">
              {gameState?.totalPlayers || 0} players · {gameState?.active ? `Round ${gameState.roundNumber}/${gameState.totalRounds}` : 'Waiting to start'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
          {!gameState?.active ? (
            <button className="btn btn-sm" style={{ background: '#fff', color: '#0369a1', border: 'none' }} onClick={handleStart}>
              ▶ Start Game
            </button>
          ) : (
            <>
              <button className="btn btn-sm" style={{ background: 'rgba(255,255,255,0.2)', color: '#fff', border: 'none' }} onClick={handleNext}>
                ⏭ Next
              </button>
              <button className="btn btn-sm" style={{ background: 'rgba(239,68,68,0.85)', color: '#fff', border: 'none' }} onClick={handleEnd}>
                ⏹ End
              </button>
            </>
          )}
          {playerName && (
            <button
              className="btn btn-sm"
              style={{ background: 'rgba(255,255,255,0.18)', color: '#fff', border: 'none' }}
              onClick={() => {
                localStorage.removeItem('quiz_player_name');
                setPlayerName('');
              }}
              title="Switch player name"
            >
              @{playerName} ✕
            </button>
          )}
        </div>
      </div>

      {/* Pinned Current Puzzle Bar (Telegram style) */}
      {gameState?.active && gameState.currentPuzzle && (
        <div className="tg-pinned">
          <div className="tg-pinned-left">
            <img className="tg-pinned-thumb" src={gameState.currentPuzzle.imageUrl} alt="Pinned puzzle" />
            <div>
              <div style={{ fontWeight: 700, color: '#0369a1' }}>
                📌 Pinned Puzzle · Round {gameState.roundNumber}/{gameState.totalRounds}
              </div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
                {gameState.puzzleSolved
                  ? `Solved! Answer: ${gameState.currentPuzzle.answer}${countdown !== null ? ` · Next in ${countdown}s` : ''}`
                  : `Worth ${gameState.potentialPoints} pts · Hints used: ${gameState.hintsGiven}/${gameState.maxHints}`}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Telegram Chat Feed */}
      <div className="tg-feed">
        {messages.map((m) => {
          if (m.type === 'system') {
            return (
              <div key={m.id} className="tg-row system">
                <div className="tg-system-pill">{m.text}</div>
              </div>
            );
          }
          const isMe = !m.isBot && playerName && m.sender.toLowerCase() === playerName.toLowerCase();
          return (
            <div key={m.id} className={`tg-row ${isMe ? 'me' : 'bot'}`}>
              <div className={`tg-bubble ${m.type === 'winner' ? 'winner' : ''} ${m.type === 'hint' ? 'hint' : ''}`}>
                <div className="tg-sender">{m.isBot ? '🤖 QuizBot' : `@${m.sender}`}</div>
                {m.imageUrl && <img className="tg-photo" src={m.imageUrl} alt="Quiz puzzle" />}
                <div>{m.text}</div>
                <div className="tg-time">{m.time}</div>
              </div>
            </div>
          );
        })}
        <div ref={feedEndRef} />
      </div>

      {/* Quick Command Chips */}
      {playerName && (
        <div className="tg-chips">
          <button className="tg-chip" onClick={handleHint} disabled={!gameState?.active || gameState?.puzzleSolved || gameState?.hintsGiven >= gameState?.maxHints}>
            💡 /hint
          </button>
          <button className="tg-chip" onClick={handleNext} disabled={!gameState?.active}>
            ⏭ /next_game
          </button>
          {!gameState?.active && (
            <button className="tg-chip" onClick={handleStart}>
              ▶ /start_game
            </button>
          )}
        </div>
      )}

      {/* Bottom Join Bar OR Telegram Message Composer */}
      {!playerName ? (
        <form className="tg-composer" onSubmit={handleJoin}>
          <input
            type="text"
            placeholder="Enter your name to join the game chat..."
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" style={{ borderRadius: 999 }}>
            Join Chat
          </button>
        </form>
      ) : (
        <form className="tg-composer" onSubmit={handleSend}>
          <input
            type="text"
            placeholder={gameState?.active ? 'Type your guess or /hint...' : 'Type a message or click Start Game...'}
            value={text}
            onChange={(e) => setText(e.target.value)}
            autoFocus
          />
          <button type="submit" className="tg-send-btn" title="Send" disabled={!text.trim()}>
            ➤
          </button>
        </form>
      )}
    </div>
  );
}
