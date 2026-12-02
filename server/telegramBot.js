import { Bot, InputFile } from 'grammy';
import fs from 'fs';
import path from 'path';

export function startTelegramBot({
  token,
  imagesDir,
  loadSettings,
  loadPlayers,
  savePlayers,
  loadPuzzles,
  gameState,
  shuffle,
  generateHint,
  getExpectedAnswer,
  formatNow
}) {
  if (!token) {
    console.log('[Telegram] No TELEGRAM_BOT_TOKEN in .env — skipping Telegram bot startup.');
    return null;
  }

  const bot = new Bot(token);

  function isAdmin(ctx) {
    const settings = loadSettings();
    const admins = settings.AUTHORIZED_ADMINS || [];
    const username = (ctx.from?.username || '').trim();
    const id = ctx.from?.id;
    return (username && admins.includes(username)) || (id && admins.includes(id));
  }

  function rememberChat(ctx) {
    if (ctx.chat?.id) {
      gameState.lastTelegramChatId = ctx.chat.id;
      gameState.lastTelegramThreadId = ctx.message?.message_thread_id ?? null;
    }
  }

  async function cleanupPreviousRoundMessages() {
    const prev = gameState.roundMessageIds || [];
    gameState.roundMessageIds = [];
    for (const item of prev) {
      try {
        await bot.api.deleteMessage(item.chatId, item.messageId);
      } catch {
        // Ignore if message is already deleted or bot lacks delete permission
      }
    }
  }

  function trackRoundMessage(chatId, messageId) {
    if (!chatId || !messageId) return;
    if (!gameState.roundMessageIds) gameState.roundMessageIds = [];
    gameState.roundMessageIds.push({ chatId, messageId });
  }

  async function sendPuzzleToTelegram(chatId, threadId) {
    if (!gameState.currentPuzzle || !chatId) return;
    await cleanupPreviousRoundMessages();
    const imgPath = path.join(imagesDir, gameState.currentPuzzle.file);
    if (!fs.existsSync(imgPath)) return;
    const opts = {
      caption: `🎯 Round ${gameState.roundNumber}/${gameState.totalRounds} — Guess the image!\n\nUse /hint if you need help (point penalty).\nJoin Now: /join_participate`
    };
    if (threadId) opts.message_thread_id = threadId;
    const sent = await bot.api.sendPhoto(chatId, new InputFile(imgPath), opts);
    trackRoundMessage(chatId, sent.message_id);
  }

  async function sendNextPuzzle(ctx) {
    rememberChat(ctx);
    await cleanupPreviousRoundMessages();
    if (!gameState.active) {
      await ctx.reply('No active game! Use /start_game first.');
      return;
    }
    if (gameState.queue.length === 0) {
      gameState.active = false;
      gameState.currentPuzzle = null;
      await ctx.reply('🏁 No more puzzles available! Game Over! Use /scores to see final rankings.');
      return;
    }

    gameState.currentPuzzle = gameState.queue.pop();
    gameState.roundNumber += 1;
    gameState.hintsGiven = 0;
    gameState.revealedHints = [];
    gameState.puzzleSolved = false;
    gameState.lastWinner = null;

    const imgPath = path.join(imagesDir, gameState.currentPuzzle.file);
    if (!fs.existsSync(imgPath)) {
      await ctx.reply('⚠️ Puzzle image file not found. Try /next_game.');
      return;
    }

    const opts = {
      caption: `🎯 Round ${gameState.roundNumber}/${gameState.totalRounds} — Guess the image!\n\nUse /hint if you need help (point penalty).\nJoin Now: /join_participate`
    };
    if (ctx.message?.message_thread_id) {
      opts.message_thread_id = ctx.message.message_thread_id;
    }
    const sent = await ctx.replyWithPhoto(new InputFile(imgPath), opts);
    trackRoundMessage(ctx.chat.id, sent.message_id);
  }

  // Expose helper so Web Dashboard Start/Next/End buttons can also post to Telegram
  gameState.telegramBridge = {
    sendCurrentPuzzle: async () => {
      if (gameState.lastTelegramChatId) {
        await sendPuzzleToTelegram(gameState.lastTelegramChatId, gameState.lastTelegramThreadId);
      }
    },
    sendText: async (text) => {
      if (gameState.lastTelegramChatId) {
        const opts = gameState.lastTelegramThreadId ? { message_thread_id: gameState.lastTelegramThreadId } : {};
        await bot.api.sendMessage(gameState.lastTelegramChatId, text, opts);
      }
    }
  };

  bot.command(['startpalaro', 'start'], async (ctx) => {
    await ctx.reply(
      '🎮 Welcome to the Quiz Image Game! 🎮\n\n' +
        'Player commands:\n' +
        '/join_participate - Join the game\n' +
        '/gamerules - View game rules\n' +
        '/scores - View leaderboard\n' +
        '/hint - Get a hint\n\n' +
        'Admin commands:\n' +
        '/start_game - Start a new game\n' +
        '/next_game - Next puzzle\n' +
        '/end_game - End current game'
    );
  });

  bot.command(['gamerules', 'rulesgame'], async (ctx) => {
    const s = loadSettings();
    await ctx.reply(
      '📜 Game Rules 📜\n\n' +
        `1. Each correct answer gives ${s.POINTS_PER_CORRECT_ANSWER} points\n` +
        `2. Each hint reduces points by ${s.HINT_PENALTY} (max ${s.MAX_HINTS} hints)\n` +
        '3. Join using /join_participate to play\n' +
        '4. First correct answer wins the round!'
    );
  });

  bot.command('join_participate', async (ctx) => {
    const username = ctx.from?.username || ctx.from?.first_name || String(ctx.from?.id);
    const fullName = [ctx.from?.first_name, ctx.from?.last_name].filter(Boolean).join(' ') || username;
    const players = loadPlayers();

    if (players.some((p) => p.username.toLowerCase() === username.toLowerCase())) {
      await ctx.reply(`@${username}, you're already in the game! Type /scores or /hint anytime.`);
      return;
    }

    players.push({ username, full_name: fullName, score: 0, join_date: formatNow() });
    savePlayers(players);
    await ctx.reply(`🎯 @${username} joined the game! Total players: ${players.length}`);
  });

  bot.command(['scores', 'leaderboard'], async (ctx) => {
    const players = loadPlayers();
    if (players.length === 0) {
      await ctx.reply('No participants yet! Join with /join_participate');
      return;
    }
    const top10 = [...players].sort((a, b) => b.score - a.score).slice(0, 10);
    const medals = ['🥇', '🥈', '🥉'];
    const lines = ['🏆 LEADERBOARD 🏆', '━━━━━━━━━━━━━━━━━━'];
    top10.forEach((p, i) => {
      const prefix = i < 3 ? medals[i] : `${i + 1}.`;
      lines.push(`${prefix} @${p.username} — ${p.score} pts`);
    });
    await ctx.reply(lines.join('\n'));
  });

  bot.command('hint', async (ctx) => {
    if (!gameState.active || !gameState.currentPuzzle) {
      await ctx.reply('No active game right now!');
      return;
    }
    if (gameState.puzzleSolved) {
      await ctx.reply('This puzzle is already solved!');
      return;
    }
    const s = loadSettings();
    const maxHints = Number(s.MAX_HINTS) || 4;
    if (gameState.hintsGiven >= maxHints) {
      await ctx.reply('⚠️ No more hints available for this puzzle.');
      return;
    }
    const answer = getExpectedAnswer(gameState.currentPuzzle);
    const hint = generateHint(answer, gameState.hintsGiven);
    gameState.hintsGiven += 1;
    gameState.revealedHints.push(hint);
    const pts = Math.max(0, (Number(s.POINTS_PER_CORRECT_ANSWER) || 5) - gameState.hintsGiven * (Number(s.HINT_PENALTY) || 1));
    const sent = await ctx.reply(`💡 Hint ${gameState.hintsGiven}/${maxHints}:\n${hint}\n\nPoints if correct: ${pts}`);
    trackRoundMessage(ctx.chat.id, sent.message_id);
  });

  bot.command('start_game', async (ctx) => {
    if (!isAdmin(ctx)) {
      await ctx.reply("⛔ You're not authorized to start the game.");
      return;
    }
    const puzzles = loadPuzzles();
    if (puzzles.length === 0) {
      await ctx.reply('No puzzles available. Upload puzzles in the web dashboard first!');
      return;
    }
    gameState.active = true;
    gameState.queue = shuffle(puzzles);
    gameState.totalRounds = gameState.queue.length;
    gameState.roundNumber = 0;
    await ctx.reply(`🎮 Game started with ${gameState.totalRounds} puzzles!`);
    await sendNextPuzzle(ctx);
  });

  bot.command('next_game', async (ctx) => {
    if (!isAdmin(ctx)) {
      await ctx.reply("⛔ You're not authorized for this action.");
      return;
    }
    await sendNextPuzzle(ctx);
  });

  bot.command('end_game', async (ctx) => {
    if (!isAdmin(ctx)) {
      await ctx.reply("⛔ You're not authorized to end the game.");
      return;
    }
    await cleanupPreviousRoundMessages();
    gameState.active = false;
    gameState.currentPuzzle = null;
    await ctx.reply('🏁 Game ended! Use /scores to see the final leaderboard.');
  });

  bot.on('message:text', async (ctx) => {
    if (!gameState.active || !gameState.currentPuzzle || gameState.puzzleSolved) return;
    const text = (ctx.message.text || '').trim();
    if (text.startsWith('/')) return;

    const username = ctx.from?.username || ctx.from?.first_name || String(ctx.from?.id);
    const players = loadPlayers();
    const player = players.find((p) => p.username.toLowerCase() === username.toLowerCase());
    if (!player) return;

    const guess = text.toLowerCase();
    const expected = getExpectedAnswer(gameState.currentPuzzle).toLowerCase();
    const stem = path.parse(gameState.currentPuzzle.file).name.toLowerCase();
    if (guess !== expected && guess !== stem) return;

    gameState.puzzleSolved = true;
    const s = loadSettings();
    const points = Math.max(0, (Number(s.POINTS_PER_CORRECT_ANSWER) || 5) - gameState.hintsGiven * (Number(s.HINT_PENALTY) || 1));
    player.score = (Number(player.score) || 0) + points;
    savePlayers(players);

    const sorted = [...players].sort((a, b) => b.score - a.score);
    const rank = sorted.findIndex((p) => p.username.toLowerCase() === player.username.toLowerCase()) + 1;
    const delaySec = Math.max(1, Number(s.NEXT_GAME_DELAY) || 10);

    await ctx.reply(
      `🥇 FIRST CORRECT!\n🏆 @${player.username} wins this round!\nAnswer: ${getExpectedAnswer(gameState.currentPuzzle)}\n+${points} pts · Total: ${player.score} pts (Rank #${rank})` +
        (s.AUTO_NEXT_ENABLED && gameState.queue.length > 0 ? `\n\n⏳ Next puzzle in ${delaySec} seconds...` : '')
    );

    if (s.AUTO_NEXT_ENABLED && gameState.queue.length > 0) {
      setTimeout(() => {
        if (gameState.active) sendNextPuzzle(ctx).catch(() => {});
      }, delaySec * 1000);
    }
  });

  bot.catch((err) => {
    console.error('[Telegram] Bot error:', err.message);
  });

  bot
    .start({
      onStart: (info) => {
        gameState.botConnected = true;
        gameState.botUsername = info.username;
        console.log(`[Telegram] Connected as @${info.username}! Ready to test on Telegram chat.`);
      }
    })
    .catch((err) => {
      gameState.botConnected = false;
      console.error('[Telegram] Failed to connect (check TELEGRAM_BOT_TOKEN in .env):', err.message);
    });

  return bot;
}
