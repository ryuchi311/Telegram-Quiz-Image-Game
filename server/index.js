import express from 'express';
import cors from 'cors';
import multer from 'multer';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { startTelegramBot } from './telegramBot.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
dotenv.config({ path: path.join(ROOT, '.env') });
const PYDATA = path.join(ROOT, 'Pydata');
const IMAGES_DIR = path.join(PYDATA, '4images');
const IMAGES_JSON = path.join(PYDATA, '4images.json');
const PLAYERS_JSON = path.join(PYDATA, 'registeredplayer.json');
const SETTINGS_JSON = path.join(PYDATA, 'settings.json');
const CLIENT_DIST = path.join(ROOT, 'client', 'dist');

const DEFAULT_SETTINGS = {
  AUTHORIZED_ADMINS: ['chicago311', 'LesterRonquillo', 'Aldrin1212'],
  POINTS_PER_CORRECT_ANSWER: 5,
  HINT_PENALTY: 1,
  MAX_HINTS: 4,
  AUTO_NEXT_ENABLED: true,
  NEXT_GAME_DELAY: 10,
  USE_DESIGNATED_CHAT: false,
  CHAT_ID: null,
  CHAT_HERE: ''
};

function ensureDirs() {
  fs.mkdirSync(IMAGES_DIR, { recursive: true });
}

function loadJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  } catch {
    return fallback;
  }
}

function saveJsonAtomic(filePath, data) {
  ensureDirs();
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmp, filePath);
}

function loadSettings() {
  const saved = loadJson(SETTINGS_JSON, null);
  if (!saved || typeof saved !== 'object') {
    saveJsonAtomic(SETTINGS_JSON, DEFAULT_SETTINGS);
    return { ...DEFAULT_SETTINGS };
  }
  return { ...DEFAULT_SETTINGS, ...saved };
}

function saveSettings(newSettings) {
  const merged = { ...loadSettings(), ...newSettings };
  saveJsonAtomic(SETTINGS_JSON, merged);
  return merged;
}

function loadPuzzles() {
  const raw = loadJson(IMAGES_JSON, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && typeof item === 'object' && (item.image || item.file))
    .map((item) => {
      const file = item.image || item.file;
      const title = item.title || path.parse(file).name;
      return { file, image: file, title };
    });
}

function loadPlayers() {
  const raw = loadJson(PLAYERS_JSON, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((p) => p && typeof p === 'object' && p.username)
    .map((p) => ({
      username: String(p.username),
      full_name: p.full_name || String(p.username),
      score: Number(p.score) || 0,
      join_date: p.join_date || formatNow()
    }));
}

function formatNow() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function slugify(name) {
  const s = (name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_-]/g, '')
    .replace(/^_+|_+$/g, '');
  return s || String(Date.now());
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// --- In-memory Quiz Game State ---
const gameState = {
  active: false,
  queue: [],
  currentPuzzle: null,
  hintsGiven: 0,
  revealedHints: [],
  puzzleSolved: false,
  lastWinner: null,
  nextRoundAt: null,
  roundNumber: 0,
  totalRounds: 0,
  timer: null,
  messages: [
    {
      id: 'welcome-1',
      sender: 'QuizBot',
      isBot: true,
      type: 'text',
      text: '🎮 Welcome to the Quiz Game Chat! Enter your name to join, then tap "Start Game" to begin.',
      time: formatNow().slice(11, 16)
    }
  ]
};

function pushMessage(msg) {
  gameState.messages.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    time: formatNow().slice(11, 16),
    ...msg
  });
  if (gameState.messages.length > 80) {
    gameState.messages = gameState.messages.slice(-80);
  }
}

function clearNextTimer() {
  if (gameState.timer) {
    clearTimeout(gameState.timer);
    gameState.timer = null;
  }
  gameState.nextRoundAt = null;
}

function getExpectedAnswer(puzzle) {
  if (!puzzle) return '';
  return (puzzle.title || path.parse(puzzle.file).name).trim();
}

function generateHint(answer, hintIndex) {
  const clean = answer.trim();
  if (!clean) return '';
  if (hintIndex === 0) {
    return `Length: ${clean.length} letters · Starts with "${clean[0].toUpperCase()}"`;
  }
  if (hintIndex === 1) {
    return clean
      .split('')
      .map((c) => (/[aeiou\s]/i.test(c) ? c : '_'))
      .join(' ');
  }
  return clean
    .split('')
    .map((c, i) => (i % 2 === 0 || c === ' ' ? c : '_'))
    .join(' ');
}

function advanceToNextPuzzle() {
  clearNextTimer();
  if (!gameState.active) return false;
  if (gameState.queue.length === 0) {
    gameState.active = false;
    gameState.currentPuzzle = null;
    gameState.puzzleSolved = false;
    pushMessage({
      sender: 'QuizBot',
      isBot: true,
      type: 'system',
      text: '🏁 No more puzzles left! Game Over! Check the Leaderboard to see the final winners.'
    });
    return false;
  }
  gameState.currentPuzzle = gameState.queue.pop();
  gameState.roundNumber += 1;
  gameState.hintsGiven = 0;
  gameState.revealedHints = [];
  gameState.puzzleSolved = false;
  gameState.lastWinner = null;
  pushMessage({
    sender: 'QuizBot',
    isBot: true,
    type: 'puzzle',
    roundNumber: gameState.roundNumber,
    totalRounds: gameState.totalRounds,
    imageUrl: `/images/${encodeURIComponent(gameState.currentPuzzle.file)}`,
    text: `🎯 Round ${gameState.roundNumber}/${gameState.totalRounds} — Guess the image! Type your answer below or tap /hint for help.`
  });
  return true;
}

function getPublicGameState() {
  const settings = loadSettings();
  const pointsPer = Number(settings.POINTS_PER_CORRECT_ANSWER) || 5;
  const hintPenalty = Number(settings.HINT_PENALTY) || 1;
  const maxHints = Number(settings.MAX_HINTS) || 4;
  const potentialPoints = Math.max(0, pointsPer - gameState.hintsGiven * hintPenalty);

  return {
    active: gameState.active,
    roundNumber: gameState.roundNumber,
    totalRounds: gameState.totalRounds,
    remainingPuzzles: gameState.queue.length,
    totalPuzzles: loadPuzzles().length,
    totalPlayers: loadPlayers().length,
    botConnected: !!gameState.botConnected,
    botUsername: gameState.botUsername || null,
    currentPuzzle: gameState.currentPuzzle
      ? {
          file: gameState.currentPuzzle.file,
          imageUrl: `/images/${encodeURIComponent(gameState.currentPuzzle.file)}`,
          answer: gameState.puzzleSolved ? getExpectedAnswer(gameState.currentPuzzle) : null
        }
      : null,
    hintsGiven: gameState.hintsGiven,
    maxHints,
    revealedHints: gameState.revealedHints,
    potentialPoints,
    puzzleSolved: gameState.puzzleSolved,
    lastWinner: gameState.lastWinner,
    nextRoundAt: gameState.nextRoundAt,
    autoNextEnabled: !!settings.AUTO_NEXT_ENABLED,
    nextGameDelay: Number(settings.NEXT_GAME_DELAY) || 10,
    messages: gameState.messages
  };
}

// --- Express App ---
const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

// Serve puzzle images
app.use('/images', express.static(IMAGES_DIR));

// Multer setup for puzzle uploads
const upload = multer({ storage: multer.memoryStorage() });

// --- Game Endpoints ---
app.get('/api/game/state', (req, res) => {
  res.json({ ok: true, state: getPublicGameState() });
});

app.post('/api/game/join', (req, res) => {
  const rawName = (req.body?.username || '').trim();
  if (!rawName) return res.status(400).json({ ok: false, msg: 'Please enter a player name' });

  const players = loadPlayers();
  let player = players.find((p) => p.username.toLowerCase() === rawName.toLowerCase());
  let isNew = false;

  if (!player) {
    player = {
      username: rawName,
      full_name: (req.body?.full_name || rawName).trim(),
      score: 0,
      join_date: formatNow()
    };
    players.push(player);
    saveJsonAtomic(PLAYERS_JSON, players);
    isNew = true;
    pushMessage({
      sender: 'QuizBot',
      isBot: true,
      type: 'system',
      text: `🎯 @${player.username} joined the game! Total players: ${players.length}`
    });
  }

  res.json({ ok: true, player, isNew, total_players: players.length });
});

app.post('/api/game/start', (req, res) => {
  const puzzles = loadPuzzles();
  if (puzzles.length === 0) {
    return res.json({ ok: false, msg: 'No puzzles available. Please upload at least one puzzle image first!' });
  }
  clearNextTimer();
  gameState.active = true;
  gameState.queue = shuffle(puzzles);
  gameState.totalRounds = gameState.queue.length;
  gameState.roundNumber = 0;
  pushMessage({
    sender: 'QuizBot',
    isBot: true,
    type: 'system',
    text: `🎮 Game started with ${gameState.totalRounds} puzzles!`
  });
  advanceToNextPuzzle();
  gameState.telegramBridge?.sendCurrentPuzzle().catch(() => {});
  res.json({ ok: true, msg: 'Game started!', state: getPublicGameState() });
});

app.post('/api/game/next', (req, res) => {
  if (!gameState.active) {
    return res.json({ ok: false, msg: 'No active game. Start a game first.' });
  }
  const hasMore = advanceToNextPuzzle();
  if (hasMore) gameState.telegramBridge?.sendCurrentPuzzle().catch(() => {});
  res.json({
    ok: true,
    gameOver: !hasMore,
    msg: hasMore ? 'Loaded next puzzle' : 'No more puzzles! Game over!',
    state: getPublicGameState()
  });
});

app.post('/api/game/end', (req, res) => {
  clearNextTimer();
  gameState.active = false;
  gameState.currentPuzzle = null;
  gameState.puzzleSolved = false;
  pushMessage({
    sender: 'QuizBot',
    isBot: true,
    type: 'system',
    text: '🏁 Game ended! Thanks for playing!'
  });
  gameState.telegramBridge?.sendText('🏁 Game ended from the Dashboard! Use /scores to see final rankings.').catch(() => {});
  res.json({ ok: true, msg: 'Game ended', state: getPublicGameState() });
});

app.post('/api/game/hint', (req, res) => {
  if (!gameState.active || !gameState.currentPuzzle) {
    return res.json({ ok: false, msg: 'No active puzzle right now.' });
  }
  if (gameState.puzzleSolved) {
    return res.json({ ok: false, msg: 'This puzzle is already solved!' });
  }
  const settings = loadSettings();
  const maxHints = Number(settings.MAX_HINTS) || 4;
  if (gameState.hintsGiven >= maxHints) {
    return res.json({ ok: false, msg: 'No more hints available for this puzzle.' });
  }

  const answer = getExpectedAnswer(gameState.currentPuzzle);
  const hint = generateHint(answer, gameState.hintsGiven);
  gameState.hintsGiven += 1;
  gameState.revealedHints.push(hint);
  const pointsPer = Number(settings.POINTS_PER_CORRECT_ANSWER) || 5;
  const hintPenalty = Number(settings.HINT_PENALTY) || 1;
  const remainingPts = Math.max(0, pointsPer - gameState.hintsGiven * hintPenalty);

  pushMessage({
    sender: 'QuizBot',
    isBot: true,
    type: 'hint',
    text: `💡 Hint ${gameState.hintsGiven}/${maxHints}: ${hint}  (Worth ${remainingPts} pts)`
  });

  res.json({ ok: true, hint, state: getPublicGameState() });
});

app.post('/api/game/guess', (req, res) => {
  const username = (req.body?.username || '').trim();
  const rawGuess = (req.body?.guess || '').trim();
  if (!username) return res.json({ ok: false, msg: 'Please join with your name first.' });
  if (!rawGuess) return res.json({ ok: false, msg: 'Please type a message.' });

  // Always show player's message in the Telegram-style chat
  pushMessage({
    sender: username,
    isBot: false,
    type: 'text',
    text: rawGuess
  });

  if (!gameState.active || !gameState.currentPuzzle || gameState.puzzleSolved) {
    return res.json({ ok: true, correct: false, state: getPublicGameState() });
  }

  const guess = rawGuess.toLowerCase();
  const expected = getExpectedAnswer(gameState.currentPuzzle).toLowerCase();
  const fileStem = path.parse(gameState.currentPuzzle.file).name.toLowerCase();

  if (guess !== expected && guess !== fileStem) {
    return res.json({ ok: true, correct: false, msg: 'Not quite — try again!', state: getPublicGameState() });
  }

  // Correct answer!
  gameState.puzzleSolved = true;
  const settings = loadSettings();
  const pointsPer = Number(settings.POINTS_PER_CORRECT_ANSWER) || 5;
  const hintPenalty = Number(settings.HINT_PENALTY) || 1;
  const pointsEarned = Math.max(0, pointsPer - gameState.hintsGiven * hintPenalty);

  const players = loadPlayers();
  let player = players.find((p) => p.username.toLowerCase() === username.toLowerCase());
  if (!player) {
    player = { username, full_name: username, score: 0, join_date: formatNow() };
    players.push(player);
  }
  player.score = (Number(player.score) || 0) + pointsEarned;
  saveJsonAtomic(PLAYERS_JSON, players);

  const sorted = [...players].sort((a, b) => b.score - a.score);
  const rank = sorted.findIndex((p) => p.username.toLowerCase() === player.username.toLowerCase()) + 1;

  gameState.lastWinner = {
    username: player.username,
    pointsEarned,
    totalScore: player.score,
    rank,
    answer: getExpectedAnswer(gameState.currentPuzzle),
    hintsUsed: gameState.hintsGiven
  };

  const delaySec = Math.max(1, Number(settings.NEXT_GAME_DELAY) || 10);
  pushMessage({
    sender: 'QuizBot',
    isBot: true,
    type: 'winner',
    text: `🥇 FIRST CORRECT! @${player.username} wins this round!\nAnswer: ${gameState.lastWinner.answer}\n🏆 +${pointsEarned} pts (Total: ${player.score} pts · Rank #${rank})${
      settings.AUTO_NEXT_ENABLED && gameState.queue.length > 0 ? `\n⏳ Next puzzle in ${delaySec}s...` : ''
    }`
  });

  if (settings.AUTO_NEXT_ENABLED && gameState.queue.length > 0) {
    gameState.nextRoundAt = Date.now() + delaySec * 1000;
    gameState.timer = setTimeout(() => {
      advanceToNextPuzzle();
    }, delaySec * 1000);
  }

  res.json({
    ok: true,
    correct: true,
    winner: gameState.lastWinner,
    state: getPublicGameState()
  });
});

// --- Puzzle Management Endpoints ---
app.get('/api/images', (req, res) => {
  ensureDirs();
  const images = loadPuzzles();
  const players = loadPlayers();
  res.json({
    images,
    total_images: images.length,
    total_players: players.length,
    running: gameState.active
  });
});

app.post('/api/upload', upload.single('image'), (req, res) => {
  ensureDirs();
  if (!req.file) return res.json({ ok: false, msg: 'No image file provided' });

  const title = (req.body?.title || '').trim();
  const ext = path.extname(req.file.originalname) || '.jpg';
  const base = slugify(title || path.parse(req.file.originalname).name);
  let filename = `${base}${ext}`;
  let dest = path.join(IMAGES_DIR, filename);
  let counter = 1;
  while (fs.existsSync(dest)) {
    filename = `${base}_${counter}${ext}`;
    dest = path.join(IMAGES_DIR, filename);
    counter += 1;
  }

  fs.writeFileSync(dest, req.file.buffer);
  const raw = loadJson(IMAGES_JSON, []);
  const list = Array.isArray(raw) ? raw : [];
  const entry = { image: filename };
  if (title) entry.title = title;
  list.push(entry);
  saveJsonAtomic(IMAGES_JSON, list);

  res.json({ ok: true, file: filename });
});

app.post('/api/rename', (req, res) => {
  const { file, new_title = '' } = req.body || {};
  if (!file) return res.json({ ok: false, msg: 'No file specified' });

  const raw = loadJson(IMAGES_JSON, []);
  const list = Array.isArray(raw) ? raw : [];
  let changed = false;

  for (const entry of list) {
    if (entry && typeof entry === 'object' && (entry.image === file || entry.file === file)) {
      if (new_title.trim()) entry.title = new_title.trim();
      else delete entry.title;
      changed = true;
      break;
    }
  }

  if (changed) {
    saveJsonAtomic(IMAGES_JSON, list);
    return res.json({ ok: true, msg: `Renamed ${file}` });
  }
  res.json({ ok: false, msg: 'Puzzle not found' });
});

app.post('/api/delete', (req, res) => {
  let files = req.body?.files || [];
  if (!Array.isArray(files)) files = [files];
  if (files.length === 0) return res.json({ ok: false, msg: 'No files specified' });

  const raw = loadJson(IMAGES_JSON, []);
  const list = Array.isArray(raw) ? raw : [];
  const filtered = list.filter(
    (entry) => entry && typeof entry === 'object' && !files.includes(entry.image) && !files.includes(entry.file)
  );
  saveJsonAtomic(IMAGES_JSON, filtered);

  for (const f of files) {
    const dest = path.join(IMAGES_DIR, f);
    if (fs.existsSync(dest)) {
      try {
        fs.unlinkSync(dest);
      } catch {
        // ignore
      }
    }
  }

  res.json({ ok: true, msg: `Deleted ${files.length} puzzle(s)` });
});

// --- Leaderboard / Players Endpoints ---
function queryPlayers(query) {
  let players = loadPlayers();
  const q = (query.q || '').trim().toLowerCase();
  if (q) {
    players = players.filter(
      (p) => p.username.toLowerCase().includes(q) || p.full_name.toLowerCase().includes(q)
    );
  }

  const sortBy = query.sort_by || 'score';
  const sortDir = (query.sort_dir || 'desc').toLowerCase();
  const dir = sortDir === 'asc' ? 1 : -1;

  players.sort((a, b) => {
    if (sortBy === 'score') return (a.score - b.score) * dir;
    return String(a[sortBy] || '').localeCompare(String(b[sortBy] || '')) * dir;
  });

  return players;
}

app.get('/api/players', (req, res) => {
  const all = queryPlayers(req.query);
  const perPage = Math.max(1, parseInt(req.query.per_page || '10', 10));
  const total = all.length;
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  let page = parseInt(req.query.page || '1', 10);
  if (isNaN(page) || page < 1) page = 1;
  if (page > totalPages) page = totalPages;

  const start = (page - 1) * perPage;
  res.json({
    players: all.slice(start, start + perPage),
    total,
    page,
    per_page: perPage,
    total_pages: totalPages
  });
});

app.get('/api/players/export', (req, res) => {
  const players = queryPlayers(req.query);
  const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const lines = ['username,full_name,score,join_date'];
  for (const p of players) {
    lines.push([p.username, p.full_name, p.score, p.join_date].map(escapeCsv).join(','));
  }
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="players.csv"');
  res.send(lines.join('\n'));
});

app.post('/api/players/reset', (req, res) => {
  saveJsonAtomic(PLAYERS_JSON, []);
  res.json({ ok: true });
});

app.post('/api/players/restore', (req, res) => {
  const players = req.body?.players;
  if (!Array.isArray(players)) return res.json({ ok: false, msg: 'No players provided' });
  saveJsonAtomic(PLAYERS_JSON, players);
  res.json({ ok: true });
});

// --- Settings Endpoints ---
app.get('/api/settings', (req, res) => {
  res.json({ ok: true, settings: loadSettings() });
});

app.post('/api/settings', (req, res) => {
  try {
    const data = req.body || {};
    const allowed = [
      'AUTHORIZED_ADMINS',
      'POINTS_PER_CORRECT_ANSWER',
      'HINT_PENALTY',
      'MAX_HINTS',
      'AUTO_NEXT_ENABLED',
      'NEXT_GAME_DELAY',
      'USE_DESIGNATED_CHAT',
      'CHAT_ID',
      'CHAT_HERE'
    ];
    const next = {};
    for (const k of allowed) {
      if (k in data) next[k] = data[k];
    }
    if (typeof next.AUTHORIZED_ADMINS === 'string') {
      next.AUTHORIZED_ADMINS = next.AUTHORIZED_ADMINS.split(',').map((s) => s.trim()).filter(Boolean);
    }
    if ('POINTS_PER_CORRECT_ANSWER' in next) next.POINTS_PER_CORRECT_ANSWER = parseInt(next.POINTS_PER_CORRECT_ANSWER, 10) || 0;
    if ('HINT_PENALTY' in next) next.HINT_PENALTY = parseInt(next.HINT_PENALTY, 10) || 0;
    if ('MAX_HINTS' in next) next.MAX_HINTS = parseInt(next.MAX_HINTS, 10) || 0;
    if ('NEXT_GAME_DELAY' in next) next.NEXT_GAME_DELAY = Math.max(1, parseInt(next.NEXT_GAME_DELAY, 10) || 10);
    if ('AUTO_NEXT_ENABLED' in next) next.AUTO_NEXT_ENABLED = Boolean(next.AUTO_NEXT_ENABLED);
    if ('USE_DESIGNATED_CHAT' in next) next.USE_DESIGNATED_CHAT = Boolean(next.USE_DESIGNATED_CHAT);

    const saved = saveSettings(next);
    res.json({ ok: true, settings: saved });
  } catch (err) {
    res.json({ ok: false, msg: err.message });
  }
});

// Serve built React frontend in production
if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.get('*', (req, res) => {
    res.sendFile(path.join(CLIENT_DIST, 'index.html'));
  });
}

const PORT = process.env.PORT || 5181;
ensureDirs();
app.listen(PORT, () => {
  console.log(`Quiz Image Game running at http://localhost:${PORT}`);
  startTelegramBot({
    token: process.env.TELEGRAM_BOT_TOKEN,
    imagesDir: IMAGES_DIR,
    loadSettings,
    loadPlayers,
    savePlayers: (players) => saveJsonAtomic(PLAYERS_JSON, players),
    loadPuzzles,
    gameState,
    shuffle,
    generateHint,
    getExpectedAnswer,
    formatNow
  });
});
