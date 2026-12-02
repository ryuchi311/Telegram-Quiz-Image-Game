# 🎯 Quiz Image Game (Telegram Bot + Web Dashboard)

A friendly, full-stack **React + Node.js/Express** picture-guessing quiz game that connects directly to **Telegram** — built to be simple for non-technical users to run and manage.

---

## ✨ Features

- **📊 Friendly Web Dashboard (`http://localhost:5181`)**:
  - Live Telegram bot connection status & active round preview
  - One-click **Start Game**, **Next Puzzle**, and **End Game** controls synced directly with your Telegram group
  - **💬 Game Chat**: Live Telegram-style web chat view
  - **🖼️ Puzzles (Single & Batch Upload)**: Drag-and-drop multiple images at once, auto-fill answers from filenames, edit answers, search, and bulk delete
  - **🏆 Leaderboard**: Ranked scores with medals, search, sorting, CSV export, and Clear Scores with Undo
  - **⚙️ Game Rules**: Plain-English controls for points per answer, hint cost, max hints, auto-next rounds, and host usernames
- **🤖 Telegram Group Bot (`grammy`)**:
  - Posts puzzle images directly in your Telegram group (including Forum/Topic groups)
  - Automatically deletes the previous round's puzzle photo & hint messages when moving to the next round so the chat stays focused on the current puzzle
  - Progressive 3-stage hint system with configurable point penalties

---

## 🚀 Quick Start (Windows — 1 Click)

1. Install **Node.js** (v18 or newer) from [nodejs.org](https://nodejs.org/).
2. Create or edit `.env` in the project root with your Telegram bot token from **@BotFather**:
   ```env
   TELEGRAM_BOT_TOKEN=your_bot_token_here
   ```
3. Double-click **`run.bat`**.
   - On first run, it will ask **`Do you want to install requirements and build the app now? [Y/N]`** — press **Y**.
   - On future runs, it detects everything is already installed and starts immediately, opening **http://localhost:5181** in your browser.

---

## 💬 Telegram Commands

### Player Commands
- `/startpalaro` or `/start` — Welcome message & command list
- `/join_participate` — Join the game to track your score
- `/gamerules` — View current scoring & hint rules
- `/hint` — Reveal a progressive hint (reduces potential points)
- `/scores` or `/leaderboard` — View the top 10 players

### Host / Admin Commands
*(Add your Telegram username under **⚙️ Game Rules → Game Hosts** in the dashboard)*
- `/start_game` — Start a new game and post the first puzzle image
- `/next_game` — Skip to the next puzzle
- `/end_game` — End the current game

---

## 🛠️ Manual Commands (Developers)

```bash
# Install all dependencies
npm run install:all

# Build the React frontend
npm run build

# Start the server + Telegram bot on port 5181
npm start
```

---

## 📁 Project Structure

```text
├── run.bat               # One-click Windows launcher & installer
├── package.json          # Root scripts
├── .env                  # TELEGRAM_BOT_TOKEN configuration
├── Pydata/
│   ├── 4images/          # Puzzle image files
│   ├── 4images.json      # Puzzle list & answers
│   ├── registeredplayer.json # Player scores & leaderboard
│   └── settings.json     # Game rules & host settings
├── server/
│   ├── index.js          # Express REST API, game engine & static frontend server
│   └── telegramBot.js    # Telegram bot bridge (grammy)
└── client/
    └── src/              # React + Vite Dashboard UI
```
