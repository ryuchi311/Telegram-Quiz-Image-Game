# Quiz Image Game — Complete Project Logic & React Full-Stack Migration Spec

This document captures all core game logic, data schemas, admin APIs, and rules extracted from the original Python implementation (`pyguessinggame.py`, `config.py`, `admin_flask.py`) so it can be cleanly rebuilt as a **Full-Stack React Web App**.

---

## 1. Project Overview

**Quiz Image Game** (originally a Telegram picture-guessing game) is a multiplayer/single-player image guessing quiz where players look at a puzzle image and guess the word/answer.

- Players earn points for correct guesses.
- Players can request progressive hints in exchange for a configurable point penalty.
- The first player to guess correctly wins the round's points.
- An Admin Dashboard lets hosts manage puzzle images/answers, view/export/reset the leaderboard, configure game rules, and start/stop the game.

---

## 2. Data Storage & Schemas (`Pydata/`)

All persistent data currently lives in `Pydata/` (preserved during migration):

### 2.1 Puzzles (`Pydata/4images.json` + `Pydata/4images/`)
- **Images folder**: `Pydata/4images/` (JPG, PNG, GIF files)
- **JSON Schema** (array of objects):
```json
[
  {
    "image": "apple.jpg",
    "title": "Apple"
  }
]
```
- `image`: Filename inside `Pydata/4images/` (slugified on upload, deduplicated with `_1`, `_2`, etc.).
- `title`: Optional human-readable puzzle title / answer. If omitted, falls back to the filename without extension.
- **Note from original Python logic**: `pyguessinggame.py` matched answers against `filename_without_extension.lower()`. In the React web app, matching should check `title` (if present) or fallback to filename stem, case-insensitively and trimmed.

### 2.2 Players / Leaderboard (`Pydata/registeredplayer.json`)
- **JSON Schema** (array of objects):
```json
[
  {
    "username": "alice",
    "full_name": "Alice Smith",
    "score": 15,
    "join_date": "2026-12-02 14:30:00"
  }
]
```
- `username`: Unique player identifier.
- `full_name`: Display name (defaults to `username`).
- `score`: Integer/number total score (defaults to `0`).
- `join_date`: Timestamp string `"YYYY-MM-DD HH:MM:SS"`.

### 2.3 Game Settings (`Pydata/settings.json`)
- **JSON Schema & Defaults**:
```json
{
  "AUTHORIZED_ADMINS": ["chicago311", "LesterRonquillo", "Aldrin1212"],
  "POINTS_PER_CORRECT_ANSWER": 5,
  "HINT_PENALTY": 1,
  "MAX_HINTS": 4,
  "AUTO_NEXT_ENABLED": true,
  "NEXT_GAME_DELAY": 60,
  "USE_DESIGNATED_CHAT": false,
  "CHAT_ID": null,
  "CHAT_HERE": ""
}
```

---

## 3. Core Game Logic

### 3.1 Game State
- `game_active: boolean` — Whether a game session is currently running.
- `puzzle_data: Puzzle[]` — Shuffled queue of remaining puzzles for the session.
- `current_puzzle: Puzzle | null` — The active puzzle being guessed.
- `hints_given: number` — Number of hints revealed for the current puzzle (resets to `0` each round).
- `puzzle_solved: boolean` — Locks the round once someone guesses correctly so points are only awarded once.
- `next_game_timer` — Scheduled countdown timer to auto-advance to the next puzzle after a round is won.

### 3.2 Starting a Game
1. Set `game_active = true`.
2. Load all puzzles from `4images.json` and shuffle them randomly.
3. Reset `hints_given = 0` and `puzzle_solved = false`.
4. Pop the next puzzle from `puzzle_data` to begin Round 1.

### 3.3 Progressive Hint System
Hints are capped at `MAX_HINTS` (default `4`). If `hints_given >= MAX_HINTS`, no more hints are given.

Given `answer` (the expected word):
1. **Hint 1 (`hints_given === 0`)**: Reveal word length and first letter.
   - Example: `Length: 5 letters | First letter: a`
2. **Hint 2 (`hints_given === 1`)**: Reveal vowels (`a, e, i, o, u`), mask consonants with `_`.
   - Example: `a___e`
3. **Hint 3+ (`hints_given >= 2`)**: Reveal every even-indexed character (`i % 2 === 0`), mask odd-indexed characters with `_`.
   - Example: `a_p_e`

After generating a hint:
- Increment `hints_given += 1`.
- Remaining potential points = `Math.max(0, POINTS_PER_CORRECT_ANSWER - (hints_given * HINT_PENALTY))`.

### 3.4 Answer Checking & Scoring
When a registered player submits a guess:
1. Ignore if `!game_active`, `!current_puzzle`, or `puzzle_solved === true`.
2. Normalize both guess and expected answer: `text.trim().toLowerCase()`.
3. If `guess === expected_answer`:
   - Immediately set `puzzle_solved = true`.
   - Calculate points:
     ```js
     const points = Math.max(0, POINTS_PER_CORRECT_ANSWER - (hints_given * HINT_PENALTY));
     ```
   - Add `points` to the player's `score` and save atomically.
   - Recompute player's rank (sorted by `score` descending).
   - Display round-win summary (winner, answer, hints used, points earned, new rank, total score).
   - If `AUTO_NEXT_ENABLED` is `true`, start a countdown for `NEXT_GAME_DELAY` seconds, then automatically advance to the next puzzle.

### 3.5 Advancing & Ending the Game
- **Next Puzzle**: Pop the next item from `puzzle_data`, reset `hints_given = 0` and `puzzle_solved = false`.
- **No Puzzles Left**: Announce Game Over, set `game_active = false`, and show the final leaderboard.
- **End Game**: Set `game_active = false`, cancel any pending `next_game_timer`, and display final standings.

---

## 4. Original Bot Commands Reference

| Command | Role | Behavior |
|---|---|---|
| `/startpalaro` | Player | Show welcome message & command list |
| `/gamerules` / `/rulesgame` | Player | Show scoring & participation rules |
| `/join_participate` | Player | Register player in `registeredplayer.json` with `score: 0` |
| `/scores` / `/leaderboard` | Player | Show top 10 players + total/active players + highest score |
| `/hint` | Player | Reveal next progressive hint (up to `MAX_HINTS`) |
| `/start_game` | Admin | Start game session & shuffle puzzles |
| `/next_game` | Admin | Advance to next puzzle |
| `/end_game` | Admin | End game & show final scores |
| `/reset_scores` | Admin | Clear all players & scores (with confirmation) |

---

## 5. Admin & Game REST API Specification

These endpoints were served by `admin_flask.py` and should be implemented in the new Node.js / Express (or Next.js) backend:

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/images/:filename` | Serve puzzle image files from `Pydata/4images/` |
| `GET` | `/api/images` | Returns `{ images, total_images, total_players, running }` |
| `POST` | `/api/upload` | Multipart upload (`image`, optional `title`); slugifies filename, saves to `Pydata/4images/`, appends to `4images.json` |
| `POST` | `/api/rename` | Body `{ file, new_title }`; updates `title` in `4images.json` |
| `POST` | `/api/delete` | Body `{ files: string[] }`; removes entries from `4images.json` and deletes image files |
| `GET` | `/api/players` | Query params: `q`, `sort_by` (`score` \| `join_date` \| `username`), `sort_dir` (`asc` \| `desc`), `page`, `per_page` |
| `GET` | `/api/players/export` | Downloads filtered/sorted players as `players.csv` |
| `POST` | `/api/players/reset` | Clears `registeredplayer.json` to `[]` |
| `POST` | `/api/players/restore` | Body `{ players: Player[] }`; restores leaderboard (used for Undo) |
| `GET` | `/api/settings` | Returns `{ ok: true, settings }` from `Pydata/settings.json` |
| `POST` | `/api/settings` | Validates & saves updated settings to `Pydata/settings.json` |
| `POST` | `/api/start` | Starts the game session / bot |
| `POST` | `/api/stop` | Stops the game session / bot |

---

## 6. Full-Stack React Web App Conversion Blueprint

### Recommended Stack
- **Frontend**: React + Vite (Tailwind CSS or clean CSS modules)
- **Backend**: Node.js + Express (with `multer` for image uploads, optional `socket.io` for real-time multiplayer rounds, and optional Telegram bot bridge via `grammy` or `telegraf` if Telegram integration is still desired)
- **Data Layer**: Reuse existing `Pydata/` JSON files + `Pydata/4images/` directly (or migrate to SQLite/PostgreSQL later)

### Core Web App Pages
1. **Play Arena (`/play`)**:
   - Join with a display name/username.
   - Live puzzle image display, answer input box, "Get Hint" button with live point-value indicator, round timer, and instant feedback when solved.
2. **Leaderboard (`/leaderboard`)**:
   - Ranked player table with medals, search, sort, pagination, CSV export, and admin reset with Undo.
3. **Admin / Host Dashboard (`/admin`)**:
   - Start/Stop game controls & live stats.
   - Drag-and-drop puzzle uploader with live image preview, answer editor, and bulk delete.
   - Plain-English Game Rules & Settings editor.
