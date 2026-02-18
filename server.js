// ============================================================
// SERVER — You're Bluffing! Online Multiplayer
// ============================================================
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" },
  pingTimeout: 60000,
  pingInterval: 25000
});

app.use(express.static(path.join(__dirname, 'public')));

const PORT = process.env.PORT || 3000;

// ============================================================
// CONSTANTS (server-authoritative)
// ============================================================
const COIN = '🪙';
const FUSE_TIME = 3000;       // 3s in ms
const TRADE_TIME = 90000;     // 90s in ms
const DEFAULT_MONEY = 90;
const AI_BID_DELAY_MIN = 400;
const AI_BID_DELAY_MAX = 2600;
const AI_DUEL_DELAY_MIN = 2000;
const AI_DUEL_DELAY_MAX = 7000;

const ANIMALS = [
  { name: 'Chicken', emoji: '🐔', value: 10 },
  { name: 'Duck',    emoji: '🦆', value: 40 },
  { name: 'Cat',     emoji: '🐱', value: 90 },
  { name: 'Dog',     emoji: '🐶', value: 160 },
  { name: 'Sheep',   emoji: '🐑', value: 250 },
  { name: 'Goat',    emoji: '🐐', value: 350 },
  { name: 'Donkey',  emoji: '🫏', value: 500 },
  { name: 'Pig',     emoji: '🐷', value: 650 },
  { name: 'Cow',     emoji: '🐄', value: 800 },
  { name: 'Horse',   emoji: '🐴', value: 1000 }
];

const DONKEY_BONUSES = [50, 100, 200, 500];
const BID_INCREMENTS = [10, 20, 50, 100, 150, 200, 250, 300, 400];

// ============================================================
// FUNNY NAME GENERATOR — Adjective + First Name
// ============================================================
const ADJECTIVES = [
  'Sneaky', 'Furious', 'Lazy', 'Cunning', 'Grumpy', 'Jolly',
  'Wicked', 'Clumsy', 'Brave', 'Cheeky', 'Dizzy', 'Fierce',
  'Goofy', 'Hasty', 'Jumpy', 'Lucky', 'Moody', 'Nerdy',
  'Peppy', 'Quirky', 'Rowdy', 'Sassy', 'Tricky', 'Witty',
  'Zany', 'Cranky', 'Dorky', 'Funky', 'Giddy', 'Huffy',
  'Icy', 'Jittery', 'Kooky', 'Loopy', 'Mushy', 'Nippy',
  'Odd', 'Plucky', 'Rusty', 'Snappy', 'Tipsy', 'Uppity',
  'Vivid', 'Wonky', 'Yappy', 'Zippy', 'Beefy', 'Crafty',
  'Daring', 'Elegant', 'Flashy', 'Greedy', 'Hungry', 'Insane'
];

const FIRST_NAMES = [
  'Bernard', 'Colette', 'Gérard', 'Brigitte', 'Marcel',
  'Simone', 'René', 'Yvette', 'Fernand', 'Huguette',
  'Albert', 'Denise', 'Gaston', 'Mireille', 'Norbert',
  'Odette', 'Raoul', 'Suzanne', 'Léon', 'Paulette',
  'Anatole', 'Bernadette', 'Célestin', 'Doris', 'Eugène',
  'Francine', 'Gustave', 'Hortense', 'Isidore', 'Josette',
  'Kevin', 'Lucienne', 'Maurice', 'Nathalie', 'Oscar',
  'Patricia', 'Quentin', 'Rosalie', 'Sylvain', 'Thérèse',
  'Ulysse', 'Violette', 'Walter', 'Xena', 'Yolanda', 'Zéphyr'
];

function generateFunnyName(usedNames = []) {
  let name;
  let attempts = 0;
  do {
    const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
    const first = FIRST_NAMES[Math.floor(Math.random() * FIRST_NAMES.length)];
    name = `${adj} ${first}`;
    attempts++;
  } while (usedNames.includes(name) && attempts < 100);
  return name;
}

// ============================================================
// EXPANDED AVATAR LIST
// ============================================================
const ALL_AVATARS = [
  '🤠', '🧑‍🌾', '👩‍🌾', '🎩', '🧙‍♀️', '🧙‍♂️',
  '🦊', '🐻', '🐼', '🐨', '🦁', '🐯',
  '🐸', '🐵', '🦉', '🦅', '🐧', '🐺',
  '🦄', '🐲', '👸', '🤴', '🥷', '🏴‍☠️',
  '🧛', '🧜‍♀️', '🧝‍♂️', '🧝‍♀️', '🤖', '👽',
  '🎅', '🧑‍🎄', '🦸‍♀️', '🦸‍♂️', '🧑‍🚀', '🧑‍🎨',
  '🧑‍🍳', '🧑‍🔬', '🧑‍✈️', '🧑‍🚒', '🥸', '🤡'
];

const PLAYER_COLORS = [
  '#FFD700', '#3498db', '#e74c3c', '#2ecc71', '#e67e22',
  '#9b59b6', '#1abc9c', '#f39c12', '#e91e63', '#00bcd4'
];

const AI_STYLES = ['conservative', 'aggressive', 'bluffer', 'balanced'];

// ============================================================
// UTILITY FUNCTIONS
// ============================================================
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
}

function gc(player, name) { return player.animals[name] || 0; }

function coinStr(n) { return `${COIN}${n}`; }

function animalValue(player) {
  let t = 0;
  ANIMALS.forEach(a => {
    const c = gc(player, a.name);
    if (c > 0) t += a.value * c * (c === 4 ? 2 : 1);
  });
  return t;
}

function totalScore(player) { return animalValue(player) + player.money; }

function addAnimal(player, name) {
  player.animals[name] = (player.animals[name] || 0) + 1;
  return player.animals[name] === 4; // returns true if set complete
}

function removeCards(player, name, count) {
  const have = gc(player, name);
  const toRemove = Math.min(have, count);
  player.animals[name] = have - toRemove;
  if (player.animals[name] <= 0) delete player.animals[name];
  return toRemove;
}

function addCards(player, name, count) {
  let setCompleted = false;
  for (let i = 0; i < count; i++) {
    if (addAnimal(player, name)) setCompleted = true;
  }
  return setCompleted;
}

// ============================================================
// ROOM MANAGEMENT
// ============================================================
const rooms = new Map(); // roomId -> RoomState

function generateRoomId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let id;
  do {
    id = '';
    for (let i = 0; i < 5; i++) id += chars[Math.floor(Math.random() * chars.length)];
  } while (rooms.has(id));
  return id;
}

function createRoom(hostSocket, hostData) {
  const roomId = generateRoomId();
  const room = {
    id: roomId,
    hostId: hostSocket.id,
    status: 'lobby', // lobby | playing | finished
    maxPlayers: hostData.maxPlayers || 5,
    minPlayers: 3,
    players: [],      // { socketId, name, avatar, color, ready, isAI, aiStyle, slot }
    game: null,        // game state during play
    settings: {
      startingMoney: DEFAULT_MONEY,
      fillWithAI: true
    },
    timers: {},        // active timers
    aiTimeouts: [],    // AI action timeouts
    aiBidGeneration: 0
  };

  // Add host as first player
  room.players.push({
    socketId: hostSocket.id,
    name: hostData.name || 'Player',
    avatar: hostData.avatar || '🤠',
    color: hostData.color || PLAYER_COLORS[0],
    ready: false,
    isAI: false,
    aiStyle: null,
    slot: 0
  });

  rooms.set(roomId, room);
  hostSocket.join(roomId);
  return room;
}

function findRoomBySocket(socketId) {
  for (const [id, room] of rooms) {
    if (room.players.some(p => p.socketId === socketId)) return room;
  }
  return null;
}

function getRoomPublicState(room) {
  return {
    id: room.id,
    status: room.status,
    maxPlayers: room.maxPlayers,
    players: room.players.map(p => ({
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      ready: p.ready,
      isAI: p.isAI,
      isHost: p.socketId === room.hostId,
      slot: p.slot
    })),
    settings: room.settings
  };
}

function addAIPlayers(room) {
  const usedNames = room.players.map(p => p.name);
  const usedAvatars = room.players.map(p => p.avatar);
  const usedColors = room.players.map(p => p.color);

  while (room.players.length < room.maxPlayers) {
    const slot = room.players.length;
    let avatar;
    do {
      avatar = ALL_AVATARS[Math.floor(Math.random() * ALL_AVATARS.length)];
    } while (usedAvatars.includes(avatar));
    usedAvatars.push(avatar);

    let color = PLAYER_COLORS[slot] || PLAYER_COLORS[Math.floor(Math.random() * PLAYER_COLORS.length)];
    if (usedColors.includes(color)) {
      color = PLAYER_COLORS.find(c => !usedColors.includes(c)) || color;
    }
    usedColors.push(color);

    const aiName = generateFunnyName(usedNames);
    usedNames.push(aiName);

    room.players.push({
      socketId: `ai_${slot}_${Date.now()}`,
      name: aiName,
      avatar: avatar,
      color: color,
      ready: true,
      isAI: true,
      aiStyle: AI_STYLES[Math.floor(Math.random() * AI_STYLES.length)],
      slot: slot
    });
  }
}

function removeRoom(roomId) {
  const room = rooms.get(roomId);
  if (room) {
    clearAllTimers(room);
    rooms.delete(roomId);
  }
}
// ============================================================
// GAME CREATION (server-authoritative)
// ============================================================
function createGameState(room) {
  const deck = [];
  ANIMALS.forEach(a => {
    for (let i = 0; i < 4; i++) deck.push({ ...a, id: `${a.name}_${i}` });
  });
  shuffle(deck);

  const players = room.players.map((p, i) => ({
    id: i,
    socketId: p.socketId,
    name: p.name,
    avatar: p.avatar,
    color: p.color,
    isAI: p.isAI,
    aiStyle: p.aiStyle || 'balanced',
    money: room.settings.startingMoney,
    animals: {}
  }));

  return {
    deck,
    players,
    currentPlayerIndex: 0,
    round: 1,
    phase: 'draw',
    revealedCard: null,
    auctionBids: {},
    highestBid: 0,
    highestBidder: null,
    auctionLog: [],
    passedPlayers: [],
    tradeTarget: null,
    tradeOffers: {},
    tradeLocks: {},
    duelStakeCount: 1,
    gameOver: false,
    totalCards: deck.length,
    donkeysDrawn: 0,
    tradeOnlyRound: 0,
    log: []
  };
}

// ============================================================
// GAME HELPERS
// ============================================================
function currentPlayer(game) {
  return game.players[game.currentPlayerIndex];
}

function getMinBid(game) {
  return game.highestBid + 10;
}

function isDonkey(card) {
  return card && card.name === 'Donkey';
}

function getCompletedFamilies(game) {
  let count = 0;
  ANIMALS.forEach(a => {
    if (game.players.some(p => gc(p, a.name) === 4)) count++;
  });
  return count;
}

function allFamiliesComplete(game) {
  return getCompletedFamilies(game) === ANIMALS.length;
}

function isTradeOnlyPhase(game) {
  return game.deck.length === 0 && !allFamiliesComplete(game);
}

function canTrade(game) {
  const p = currentPlayer(game);
  const card = game.revealedCard;
  if (!card) return false;
  if (gc(p, card.name) < 1) return false;
  return game.players.some(o => o.id !== p.id && gc(o, card.name) >= 1);
}

function getTradeTargets(game) {
  const p = currentPlayer(game);
  const card = game.revealedCard;
  return game.players.filter(o => o.id !== p.id && gc(o, card.name) >= 1);
}

function getMaxStake(p1, p2, animalName) {
  return Math.min(gc(p1, animalName), gc(p2, animalName));
}

function getFamilyDetails(game) {
  return ANIMALS.map(a => {
    const owner = game.players.find(p => gc(p, a.name) === 4);
    const complete = !!owner;
    const dist = game.players.map(p => ({
      player: { id: p.id, name: p.name, avatar: p.avatar, color: p.color },
      count: gc(p, a.name)
    })).filter(d => d.count > 0);
    return { animal: a, complete, owner: owner ? { id: owner.id, name: owner.name, avatar: owner.avatar, color: owner.color } : null, dist };
  });
}

function getTradeOnlyPairs(game) {
  const pairs = [];
  getFamilyDetails(game).forEach(f => {
    if (f.complete) return;
    const holders = f.dist.filter(d => d.count > 0);
    if (holders.length >= 2) {
      for (let i = 0; i < holders.length; i++) {
        for (let j = 0; j < holders.length; j++) {
          if (i !== j) {
            pairs.push({
              animal: f.animal,
              initiatorId: holders[i].player.id,
              targetId: holders[j].player.id,
              initiatorCount: holders[i].count,
              targetCount: holders[j].count
            });
          }
        }
      }
    }
  });
  return pairs;
}

function canAnyTradeHappen(game) {
  return getTradeOnlyPairs(game).length > 0;
}

function addGameLog(room, msg, cssClass = '') {
  const entry = { msg, cssClass, turn: room.game ? room.game.round : 0 };
  room.game.log.push(entry);
  if (room.game.log.length > 150) room.game.log.shift();
  io.to(room.id).emit('log', entry);
}

// ============================================================
// TIMER MANAGEMENT
// ============================================================
function clearAllTimers(room) {
  Object.values(room.timers).forEach(t => clearInterval(t));
  room.timers = {};
  room.aiTimeouts.forEach(t => clearTimeout(t));
  room.aiTimeouts = [];
  room.aiBidGeneration++;
}

function startFuseTimer(room, onExpire) {
  clearAllTimers(room);
  let fuseMs = FUSE_TIME;
  room.timers.fuse = setInterval(() => {
    fuseMs -= 50;
    io.to(room.id).emit('fuse-tick', { ms: fuseMs, total: FUSE_TIME });
    if (fuseMs <= 0) {
      clearInterval(room.timers.fuse);
      delete room.timers.fuse;
      onExpire();
    }
  }, 50);
  room.timers.fuseReset = () => {
    fuseMs = FUSE_TIME;
  };
}

function resetFuseTimer(room) {
  if (room.timers.fuseReset) room.timers.fuseReset();
}

function startTradeTimer(room, onExpire) {
  if (room.timers.trade) clearInterval(room.timers.trade);
  let tradeMs = TRADE_TIME;
  room.timers.trade = setInterval(() => {
    tradeMs -= 200;
    io.to(room.id).emit('trade-timer-tick', { ms: tradeMs, total: TRADE_TIME });
    if (tradeMs <= 0) {
      clearInterval(room.timers.trade);
      delete room.timers.trade;
      onExpire();
    }
  }, 200);
}

function clearTradeTimer(room) {
  if (room.timers.trade) {
    clearInterval(room.timers.trade);
    delete room.timers.trade;
  }
}

// ============================================================
// GAME STATE EMISSION — what each player sees
// ============================================================
function getPlayerView(room, socketId) {
  const game = room.game;
  if (!game) return null;

  const myPlayer = game.players.find(p => p.socketId === socketId);
  const myId = myPlayer ? myPlayer.id : -1;

  return {
    round: game.round,
    phase: game.phase,
    currentPlayerIndex: game.currentPlayerIndex,
    revealedCard: game.revealedCard,
    highestBid: game.highestBid,
    highestBidder: game.highestBidder ? {
      id: game.highestBidder.id,
      name: game.highestBidder.name,
      avatar: game.highestBidder.avatar,
      color: game.highestBidder.color
    } : null,
    auctionLog: game.auctionLog,
    passedPlayers: game.passedPlayers,
    duelStakeCount: game.duelStakeCount,
    tradeTarget: game.tradeTarget ? {
      id: game.tradeTarget.id,
      name: game.tradeTarget.name,
      avatar: game.tradeTarget.avatar,
      color: game.tradeTarget.color
    } : null,
    tradeLocks: game.tradeLocks,
    donkeysDrawn: game.donkeysDrawn,
    totalCards: game.totalCards,
    deckCount: game.deck.length,
    gameOver: game.gameOver,
    tradeOnlyRound: game.tradeOnlyRound,
    myId: myId,
    players: game.players.map(p => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      isAI: p.isAI,
      money: p.id === myId ? p.money : null,  // hide others' money
      animals: p.animals,
      score: totalScore(p)
    })),
    families: getFamilyDetails(game),
    completedFamilies: getCompletedFamilies(game),
    log: game.log
  };
}

function emitGameState(room) {
  room.players.forEach(p => {
    if (!p.isAI) {
      const view = getPlayerView(room, p.socketId);
      io.to(p.socketId).emit('game-state', view);
    }
  });
}

function emitEvent(room, event, data) {
  io.to(room.id).emit(event, data);
}

// ============================================================
// GAME FLOW — SERVER SIDE
// ============================================================
function startGameInRoom(room) {
  if (room.settings.fillWithAI) {
    addAIPlayers(room);
  }

  room.status = 'playing';
  room.game = createGameState(room);

  addGameLog(room, `🎮 Game started! ${room.players.length} players. Collect all 10 families!`, 'log-highlight');
  emitGameState(room);

  setTimeout(() => startTurn(room), 1000);
}

function startTurn(room) {
  const game = room.game;
  clearAllTimers(room);

  game.auctionBids = {};
  game.auctionLog = [];
  game.passedPlayers = [];
  game.highestBid = 0;
  game.highestBidder = null;
  game.tradeTarget = null;
  game.tradeOffers = {};
  game.tradeLocks = {};
  game.revealedCard = null;
  game.phase = 'draw';
  game.duelStakeCount = 1;

  if (allFamiliesComplete(game)) {
    endGame(room);
    return;
  }

  if (game.deck.length === 0) {
    startTradeOnlyTurn(room);
    return;
  }

  const player = currentPlayer(game);
  emitEvent(room, 'turn-transition', {
    player: { id: player.id, name: player.name, avatar: player.avatar, color: player.color }
  });

  setTimeout(() => {
    emitGameState(room);
    if (player.isAI) {
      aiTurn(room);
    }
    // human waits for 'draw-card' event
  }, 1300);
}

function nextTurn(room) {
  const game = room.game;
  clearAllTimers(room);

  game.auctionBids = {};
  game.auctionLog = [];
  game.passedPlayers = [];
  game.highestBid = 0;
  game.highestBidder = null;
  game.tradeLocks = {};

  game.currentPlayerIndex = (game.currentPlayerIndex + 1) % game.players.length;
  if (game.currentPlayerIndex === 0) game.round++;

  if (allFamiliesComplete(game)) {
    endGame(room);
    return;
  }

  emitGameState(room);
  setTimeout(() => startTurn(room), 300);
}

// ============================================================
// DRAW PHASE
// ============================================================
function drawCard(room) {
  const card = room.game.deck.pop();
  room.game.revealedCard = card;
  return card;
}

function handleDraw(room, socketId) {
  const game = room.game;
  const player = currentPlayer(game);

  // Verify it's this player's turn
  if (player.socketId !== socketId) return;
  if (game.phase !== 'draw') return;

  const card = drawCard(room);
  addGameLog(room, `${player.avatar} ${player.name} drew: ${card.emoji} ${card.name} (${card.value})`);

  if (isDonkey(card)) {
    game.donkeysDrawn++;
    handleDonkeyEvent(room, () => {
      game.phase = 'choose_action';
      emitGameState(room);
    });
  } else {
    game.phase = 'choose_action';
    emitGameState(room);
  }
}

// ============================================================
// DONKEY EVENT
// ============================================================
function handleDonkeyEvent(room, callback) {
  const game = room.game;
  const donkeyNum = game.donkeysDrawn;
  const bonusIndex = Math.min(donkeyNum - 1, DONKEY_BONUSES.length - 1);
  const bonus = DONKEY_BONUSES[bonusIndex];

  const distributions = game.players.map(p => {
    const oldMoney = p.money;
    p.money += bonus;
    return { id: p.id, name: p.name, avatar: p.avatar, color: p.color, oldMoney, bonus };
  });

  addGameLog(room, `🫏 Donkey #${donkeyNum}! Everyone +${coinStr(bonus)}!`, 'log-donkey');

  emitEvent(room, 'donkey-event', {
    donkeyNum,
    bonus,
    distributions
  });

  const delay = 3000 + game.players.length * 250;
  setTimeout(() => {
    emitGameState(room);
    if (callback) callback();
  }, delay);
}

// ============================================================
// CHOOSE ACTION (Auction or Duel)
// ============================================================
function handleChooseAction(room, socketId, action) {
  const game = room.game;
  const player = currentPlayer(game);

  if (player.socketId !== socketId) return;
  if (game.phase !== 'choose_action') return;

  if (action === 'auction') {
    startAuction(room);
  } else if (action === 'duel') {
    if (!canTrade(game)) return;
    game.phase = 'trade_target';
    emitGameState(room);
  }
}

// ============================================================
// AUCTION — Server-authoritative
// ============================================================
function startAuction(room) {
  const game = room.game;
  game.phase = 'auction_bid';
  game.auctionBids = {};
  game.auctionLog = [];
  game.passedPlayers = [currentPlayer(game).id];
  game.highestBid = 0;
  game.highestBidder = null;

  const cp = currentPlayer(game);
  addGameLog(room, `🔨 ${cp.avatar} ${cp.name} auctions ${game.revealedCard.emoji} ${game.revealedCard.name}!`, 'log-auction');

  emitGameState(room);

  startFuseTimer(room, () => auctionFuseExpired(room));
  scheduleAIBids(room);
}

function handlePlayerBid(room, socketId, increment) {
  const game = room.game;
  if (game.phase !== 'auction_bid') return;

  const player = game.players.find(p => p.socketId === socketId);
  if (!player) return;
  if (player.id === currentPlayer(game).id) return; // auctioneer can't bid
  if (game.passedPlayers.includes(player.id)) return;

  const newBid = game.highestBid + increment;
  const minBid = getMinBid(game);

  if (newBid < minBid || newBid > player.money) return;

  game.auctionBids[player.id] = newBid;
  game.highestBid = newBid;
  game.highestBidder = player;
  game.auctionLog.push({ playerId: player.id, amount: newBid, pass: false });

  addGameLog(room, `${player.avatar} ${player.name} bids ${coinStr(newBid)}`, 'log-auction');

  resetFuseTimer(room);
  emitGameState(room);
  scheduleAIBids(room);
}

function handlePlayerPass(room, socketId) {
  const game = room.game;
  if (game.phase !== 'auction_bid') return;

  const player = game.players.find(p => p.socketId === socketId);
  if (!player) return;
  if (player.id === currentPlayer(game).id) return;
  if (game.passedPlayers.includes(player.id)) return;

  game.passedPlayers.push(player.id);
  game.auctionLog.push({ playerId: player.id, amount: 0, pass: true });

  addGameLog(room, `${player.avatar} ${player.name} passes`, 'log-auction');

  emitGameState(room);

  // Check if all non-auctioneer passed
  const allPassed = game.players.every(p =>
    p.id === currentPlayer(game).id || game.passedPlayers.includes(p.id)
  );
  if (allPassed) {
    clearAllTimers(room);
    setTimeout(() => auctionFuseExpired(room), 500);
  }
}

// ============================================================
// AI AUCTION BIDS
// ============================================================
function scheduleAIBids(room) {
  const game = room.game;
  room.aiTimeouts.forEach(t => clearTimeout(t));
  room.aiTimeouts = [];
  const gen = ++room.aiBidGeneration;

  game.players.forEach(ai => {
    if (!ai.isAI) return;
    if (ai.id === currentPlayer(game).id) return;
    if (game.passedPlayers.includes(ai.id)) return;

    const delay = AI_BID_DELAY_MIN + Math.random() * (AI_BID_DELAY_MAX - AI_BID_DELAY_MIN);
    const t = setTimeout(() => {
      if (gen !== room.aiBidGeneration) return;
      if (game.phase !== 'auction_bid') return;
      aiPlaceBid(room, ai, gen);
    }, delay);
    room.aiTimeouts.push(t);
  });
}

function aiMaxWill(ai, card, game) {
  const own = gc(ai, card.name);
  let base = card.value;
  if (own === 3) base *= 3.5;
  else if (own === 2) base *= 1.8;
  else if (own === 1) base *= 1.2;
  else base *= 0.7;

  switch (ai.aiStyle) {
    case 'aggressive': base *= 1.4; break;
    case 'conservative': base *= 0.6; break;
    case 'bluffer': base *= (Math.random() > 0.4 ? 1.6 : 0.3); break;
    default: base *= 1.0;
  }

  if (own < 3) base = Math.min(base, ai.money * 0.5);
  else base = Math.min(base, ai.money * 0.8);

  if (game.deck.length / game.totalCards < 0.3) base *= 0.8;

  return Math.floor(base / 10) * 10;
}

function aiPlaceBid(room, ai, gen) {
  const game = room.game;
  if (gen !== room.aiBidGeneration) return;
  if (game.phase !== 'auction_bid') return;
  if (game.passedPlayers.includes(ai.id)) return;

  const minBid = getMinBid(game);
  const maxW = aiMaxWill(ai, game.revealedCard, game);

  if (minBid <= maxW && minBid <= ai.money) {
    const poss = BID_INCREMENTS.filter(n => {
      const b = game.highestBid + n;
      return b >= minBid && b <= ai.money && b <= maxW;
    });
    let bid;
    if (poss.length > 0) {
      bid = game.highestBid + poss[Math.floor(Math.random() * poss.length)];
    } else {
      bid = minBid;
    }
    bid = Math.min(bid, ai.money, maxW);
    bid = Math.floor(bid / 10) * 10;

    if (bid < minBid) {
      aiPassAuction(room, ai);
      return;
    }

    game.auctionBids[ai.id] = bid;
    game.highestBid = bid;
    game.highestBidder = ai;
    game.auctionLog.push({ playerId: ai.id, amount: bid, pass: false });

    addGameLog(room, `${ai.avatar} ${ai.name} bids ${coinStr(bid)}`, 'log-auction');

    resetFuseTimer(room);
    emitGameState(room);
    scheduleAIBids(room);
  } else {
    aiPassAuction(room, ai);
  }
}

function aiPassAuction(room, ai) {
  const game = room.game;
  game.passedPlayers.push(ai.id);
  game.auctionLog.push({ playerId: ai.id, amount: 0, pass: true });

  addGameLog(room, `${ai.avatar} ${ai.name} passes`, 'log-auction');

  emitGameState(room);

  const allPassed = game.players.every(p =>
    p.id === currentPlayer(game).id || game.passedPlayers.includes(p.id)
  );
  if (allPassed) {
    clearAllTimers(room);
    setTimeout(() => auctionFuseExpired(room), 500);
  }
}

// ============================================================
// AUCTION RESOLVE + COUNTER-BUY
// ============================================================
function auctionFuseExpired(room) {
  const game = room.game;
  clearAllTimers(room);

  if (game.highestBidder && game.highestBid > 0) {
    game.phase = 'auction_counterbuy';
    showCounterBuyPhase(room);
  } else {
    resolveAuctionNoBids(room);
  }
}

function showCounterBuyPhase(room) {
  const game = room.game;
  const auctioneer = currentPlayer(game);
  const winner = game.highestBidder;
  const amt = game.highestBid;
  const card = game.revealedCard;

  emitGameState(room);

  if (auctioneer.isAI) {
    aiDecideCounterBuy(room, auctioneer, winner, amt, card);
  }
  // Human will respond via 'counter-buy' or 'decline-counter-buy' events
}

function handleCounterBuy(room, socketId) {
  const game = room.game;
  if (game.phase !== 'auction_counterbuy') return;

  const auctioneer = currentPlayer(game);
  if (auctioneer.socketId !== socketId) return;

  const winner = game.highestBidder;
  const amt = game.highestBid;
  const card = game.revealedCard;

  if (auctioneer.money < amt) return;

  auctioneer.money -= amt;
  winner.money += amt;
  const setComplete = addAnimal(auctioneer, card.name);

  addGameLog(room, `💰 ${auctioneer.avatar} ${auctioneer.name} counter-buys ${card.emoji} for ${coinStr(amt)}!`, 'log-highlight');

  emitEvent(room, 'auction-result', {
    type: 'counter-buy',
    auctioneer: { id: auctioneer.id, name: auctioneer.name, avatar: auctioneer.avatar, color: auctioneer.color },
    winner: { id: winner.id, name: winner.name, avatar: winner.avatar, color: winner.color },
    card: card,
    amount: amt,
    setComplete,
    // Modification: show animal logo of the animal being paid for
    paidAnimalEmoji: card.emoji
  });

  game.phase = 'auction_resolve';
  emitGameState(room);
}

function handleDeclineCounterBuy(room, socketId) {
  const game = room.game;
  if (game.phase !== 'auction_counterbuy') return;

  const auctioneer = currentPlayer(game);
  if (auctioneer.socketId !== socketId) return;

  resolveAuctionWinner(room);
}

function aiDecideCounterBuy(room, auctioneer, winner, amt, card) {
  const own = gc(auctioneer, card.name);
  let wantBuy = false;

  if (auctioneer.money >= amt) {
    if (own >= 2) wantBuy = Math.random() > 0.2;
    else if (own === 1) wantBuy = Math.random() > 0.6;
    else wantBuy = Math.random() > 0.85;
    if (amt > auctioneer.money * 0.7) wantBuy = false;
    if (auctioneer.aiStyle === 'aggressive') wantBuy = wantBuy || Math.random() > 0.5;
    if (auctioneer.aiStyle === 'conservative') wantBuy = wantBuy && Math.random() > 0.4;
  }

  setTimeout(() => {
    if (wantBuy) {
      auctioneer.money -= amt;
      winner.money += amt;
      const setComplete = addAnimal(auctioneer, card.name);

      addGameLog(room, `💰 ${auctioneer.avatar} ${auctioneer.name} counter-buys ${card.emoji} for ${coinStr(amt)}!`, 'log-highlight');

      emitEvent(room, 'auction-result', {
        type: 'counter-buy',
        auctioneer: { id: auctioneer.id, name: auctioneer.name, avatar: auctioneer.avatar, color: auctioneer.color },
        winner: { id: winner.id, name: winner.name, avatar: winner.avatar, color: winner.color },
        card, amount: amt, setComplete,
        paidAnimalEmoji: card.emoji
      });

      game.phase = 'auction_resolve';
      emitGameState(room);
    } else {
      resolveAuctionWinner(room);
    }
  }, 1000);
}

function resolveAuctionWinner(room) {
  const game = room.game;
  game.phase = 'auction_resolve';

  const card = game.revealedCard;
  const auctioneer = currentPlayer(game);
  const w = game.highestBidder;
  const amt = game.highestBid;

  w.money -= amt;
  auctioneer.money += amt;
  const setComplete = addAnimal(w, card.name);

  addGameLog(room, `✅ ${w.avatar} ${w.name} wins ${card.emoji} for ${coinStr(amt)}`, 'log-highlight');

  emitEvent(room, 'auction-result', {
    type: 'won',
    auctioneer: { id: auctioneer.id, name: auctioneer.name, avatar: auctioneer.avatar, color: auctioneer.color },
    winner: { id: w.id, name: w.name, avatar: w.avatar, color: w.color },
    card, amount: amt, setComplete,
    // Modification: show animal logo when paying highest bidder
    paidAnimalEmoji: card.emoji
  });

  emitGameState(room);
}

function resolveAuctionNoBids(room) {
  const game = room.game;
  game.phase = 'auction_resolve';

  const card = game.revealedCard;
  const auctioneer = currentPlayer(game);
  const setComplete = addAnimal(auctioneer, card.name);

  addGameLog(room, `😅 No bids! ${auctioneer.avatar} gets ${card.emoji} free!`, 'log-highlight');

  emitEvent(room, 'auction-result', {
    type: 'no-bids',
    auctioneer: { id: auctioneer.id, name: auctioneer.name, avatar: auctioneer.avatar, color: auctioneer.color },
    card, setComplete
  });

  emitGameState(room);
}

// ============================================================
// DUEL FLOW — Server-authoritative
// ============================================================
function handleSelectDuelTarget(room, socketId, targetId) {
  const game = room.game;
  const player = currentPlayer(game);

  if (player.socketId !== socketId) return;
  if (game.phase !== 'trade_target') return;

  const target = game.players.find(p => p.id === targetId);
  if (!target) return;
  if (gc(target, game.revealedCard.name) < 1) return;

  game.tradeTarget = target;
  addAnimal(player, game.revealedCard.name);

  const maxStake = getMaxStake(player, target, game.revealedCard.name);

  if (maxStake <= 1) {
    game.duelStakeCount = 1;
    startDuelBidding(room);
  } else {
    game.phase = 'stake_selection';
    emitGameState(room);
  }
}

function handleStakeSelection(room, socketId, stake) {
  const game = room.game;
  const player = currentPlayer(game);

  if (player.socketId !== socketId) return;
  if (game.phase !== 'stake_selection') return;

  const maxStake = getMaxStake(player, game.tradeTarget, game.revealedCard.name);
  stake = Math.max(1, Math.min(stake, maxStake));

  game.duelStakeCount = stake;
  startDuelBidding(room);
}

function startDuelBidding(room) {
  const game = room.game;
  game.phase = 'trade_offer';
  game.tradeOffers = {};
  game.tradeLocks = {};

  const p1 = currentPlayer(game);
  const p2 = game.tradeTarget;

  addGameLog(room, `⚔️ ${p1.avatar} vs ${p2.avatar} for ${game.revealedCard.emoji}×${game.duelStakeCount}!`, 'log-trade');

  emitGameState(room);

  // AI players lock in
  if (p1.isAI) {
    const delay = AI_DUEL_DELAY_MIN + Math.random() * (AI_DUEL_DELAY_MAX - AI_DUEL_DELAY_MIN);
    const t = setTimeout(() => {
      aiTradeOffer(room, p1);
      game.tradeLocks[p1.id] = true;
      emitGameState(room);
      checkBothLocked(room);
    }, delay);
    room.aiTimeouts.push(t);
  }

  if (p2.isAI) {
    const delay = AI_DUEL_DELAY_MIN + Math.random() * (AI_DUEL_DELAY_MAX - AI_DUEL_DELAY_MIN);
    const t = setTimeout(() => {
      aiTradeOffer(room, p2);
      game.tradeLocks[p2.id] = true;
      emitGameState(room);
      checkBothLocked(room);
    }, delay);
    room.aiTimeouts.push(t);
  }

  // Start trade timer
  startTradeTimer(room, () => forceTradeResolve(room));
}

function handleDuelLockIn(room, socketId, bidAmount) {
  const game = room.game;
  if (game.phase !== 'trade_offer') return;

  const player = game.players.find(p => p.socketId === socketId);
  if (!player) return;

  const p1 = currentPlayer(game);
  const p2 = game.tradeTarget;

  if (player.id !== p1.id && player.id !== p2.id) return;
  if (game.tradeLocks[player.id]) return;

  bidAmount = Math.max(0, Math.min(bidAmount, player.money));
  bidAmount = Math.floor(bidAmount / 10) * 10;

  game.tradeOffers[player.id] = bidAmount;
  game.tradeLocks[player.id] = true;

  addGameLog(room, `🔒 ${player.avatar} ${player.name} locked in`, 'log-trade');

  emitGameState(room);
  checkBothLocked(room);
}

function checkBothLocked(room) {
  const game = room.game;
  const p1 = currentPlayer(game);
  const p2 = game.tradeTarget;

  if (game.tradeLocks[p1.id] && game.tradeLocks[p2.id]) {
    clearTradeTimer(room);
    addGameLog(room, `🔒 Both locked! Revealing...`, 'log-trade');
    setTimeout(() => resolveDuel(room), 1500);
  }
}

function forceTradeResolve(room) {
  const game = room.game;
  clearTradeTimer(room);

  const p1 = currentPlayer(game);
  const p2 = game.tradeTarget;

  [p1, p2].forEach(p => {
    if (!game.tradeLocks[p.id]) {
      if (p.isAI) {
        aiTradeOffer(room, p);
      } else {
        game.tradeOffers[p.id] = game.tradeOffers[p.id] || 0;
      }
      game.tradeLocks[p.id] = true;
    }
  });

  addGameLog(room, `⏰ Time's up!`, 'log-trade');
  emitGameState(room);
  setTimeout(() => resolveDuel(room), 800);
}

function aiTradeOffer(room, ai) {
  const game = room.game;
  const card = game.revealedCard;
  const own = gc(ai, card.name);
  let offer = 0;
  const base = card.value;

  switch (ai.aiStyle) {
    case 'aggressive': offer = Math.floor(base * (0.5 + Math.random() * 0.8)); break;
    case 'conservative': offer = Math.floor(base * (0.1 + Math.random() * 0.4)); break;
    case 'bluffer': offer = Math.random() > 0.6 ? Math.floor(base * (0.8 + Math.random() * 0.5)) : 0; break;
    default: offer = Math.floor(base * (0.3 + Math.random() * 0.5));
  }

  if (own >= 2) offer = Math.floor(offer * 1.5);
  if (own >= 3) offer = Math.floor(offer * 2);
  if (isTradeOnlyPhase(game)) offer = Math.floor(offer * 1.5);

  offer = Math.min(offer, ai.money);
  offer = Math.floor(offer / 10) * 10;

  game.tradeOffers[ai.id] = offer;
}

// ============================================================
// DUEL RESOLVE
// ============================================================
function resolveDuel(room) {
  const game = room.game;
  clearAllTimers(room);
  game.phase = 'trade_resolve';

  const p1 = currentPlayer(game);
  const p2 = game.tradeTarget;
  const animal = game.revealedCard;
  const o1 = game.tradeOffers[p1.id] || 0;
  const o2 = game.tradeOffers[p2.id] || 0;
  const stake = game.duelStakeCount;

  let winner, loser, winOffer, loseOffer;
  if (o1 >= o2) {
    winner = p1; loser = p2; winOffer = o1; loseOffer = o2;
  } else {
    winner = p2; loser = p1; winOffer = o2; loseOffer = o1;
  }

  const diff = winOffer - loseOffer;

  winner.money -= winOffer;
  loser.money -= loseOffer;
  loser.money += diff;

  const actualStolen = removeCards(loser, animal.name, stake);
  const setComplete = addCards(winner, animal.name, actualStolen);

  addGameLog(room, `⚔️ ${p1.avatar}:${coinStr(o1)} vs ${p2.avatar}:${coinStr(o2)}`, 'log-trade');
  addGameLog(room, `🏆 ${winner.avatar} wins ${actualStolen}${animal.emoji}! Loser gets +${coinStr(diff)}`, 'log-highlight');

  emitEvent(room, 'duel-result', {
    p1: { id: p1.id, name: p1.name, avatar: p1.avatar, color: p1.color, bid: o1 },
    p2: { id: p2.id, name: p2.name, avatar: p2.avatar, color: p2.color, bid: o2 },
    winner: { id: winner.id, name: winner.name, avatar: winner.avatar, color: winner.color },
    loser: { id: loser.id, name: loser.name, avatar: loser.avatar, color: loser.color },
    animal, stake, actualStolen, diff, winOffer, loseOffer, setComplete
  });

  emitGameState(room);
}

// ============================================================
// AI TURN (normal)
// ============================================================
function aiTurn(room) {
  const game = room.game;
  const p = currentPlayer(game);

  if (game.deck.length === 0) {
    startTradeOnlyTurn(room);
    return;
  }

  const card = drawCard(room);
  addGameLog(room, `${p.avatar} ${p.name} draws ${card.emoji} ${card.name}`);

  emitGameState(room);

  if (isDonkey(card)) {
    game.donkeysDrawn++;
    handleDonkeyEvent(room, () => {
      aiChooseAction(room, p);
    });
  } else {
    setTimeout(() => aiChooseAction(room, p), 1200);
  }
}

function aiChooseAction(room, p) {
  const game = room.game;
  const ct = canTrade(game);
  const own = gc(p, game.revealedCard.name);

  if (ct && own >= 1 && Math.random() > 0.35) {
    aiInitiateDuel(room);
  } else {
    startAuction(room);
  }
}

function aiInitiateDuel(room) {
  const game = room.game;
  const p = currentPlayer(game);
  const targets = getTradeTargets(game);

  if (targets.length === 0) {
    startAuction(room);
    return;
  }

  const target = targets[Math.floor(Math.random() * targets.length)];
  game.tradeTarget = target;
  addAnimal(p, game.revealedCard.name);

  addGameLog(room, `⚔️ ${p.avatar} challenges ${target.avatar} for ${game.revealedCard.emoji}!`, 'log-trade');

  const maxStk = getMaxStake(p, target, game.revealedCard.name);
  const own = gc(p, game.revealedCard.name);
  game.duelStakeCount = (own >= 3 && maxStk >= 2) ? 2 : ((Math.random() > 0.5 && maxStk >= 2) ? 2 : 1);

  emitGameState(room);
  startDuelBidding(room);
}

// ============================================================
// TRADE-ONLY PHASE
// ============================================================
function startTradeOnlyTurn(room) {
  const game = room.game;
  game.tradeOnlyRound++;

  const p = currentPlayer(game);

  if (allFamiliesComplete(game)) {
    endGame(room);
    return;
  }

  if (!canAnyTradeHappen(game)) {
    addGameLog(room, `⚠️ No more trades possible! Ending.`, 'log-highlight');
    endGame(room);
    return;
  }

  emitEvent(room, 'turn-transition', {
    player: { id: p.id, name: p.name, avatar: p.avatar, color: p.color }
  });

  setTimeout(() => {
    emitGameState(room);
    if (p.isAI) {
      aiTradeOnlyTurn(room, p);
    }
    // Human handles via 'trade-only-pick-animal' and 'trade-only-pick-target'
  }, 1300);
}

function handleTradeOnlyPickAnimal(room, socketId, animalName) {
  const game = room.game;
  const player = currentPlayer(game);
  if (player.socketId !== socketId) return;

  const animal = ANIMALS.find(a => a.name === animalName);
  if (!animal) return;
  if (gc(player, animalName) < 1) return;

  game.revealedCard = animal;

  const targets = game.players.filter(o => o.id !== player.id && gc(o, animalName) >= 1);
  if (targets.length === 1) {
    handleTradeOnlyPickTarget(room, socketId, targets[0].id);
    return;
  }

  game.phase = 'trade_only_target';
  emitGameState(room);
}

function handleTradeOnlyPickTarget(room, socketId, targetId) {
  const game = room.game;
  const player = currentPlayer(game);
  if (player.socketId !== socketId) return;

  const target = game.players.find(p => p.id === targetId);
  if (!target) return;

  game.tradeTarget = target;
  game.tradeOffers = {};
  game.tradeLocks = {};
  game.duelStakeCount = 1;

  const maxStake = getMaxStake(player, target, game.revealedCard.name);
  if (maxStake <= 1) {
    game.duelStakeCount = 1;
    startDuelBidding(room);
  } else {
    game.phase = 'stake_selection';
    emitGameState(room);
  }
}

function aiTradeOnlyTurn(room, p) {
  const game = room.game;
  const pairs = getTradeOnlyPairs(game).filter(pair => pair.initiatorId === p.id);

  if (pairs.length === 0) {
    addGameLog(room, `${p.avatar} no trades available. Skip...`);
    setTimeout(() => nextTurn(room), 600);
    return;
  }

  let best = null, bestS = -1;
  pairs.forEach(pair => {
    let s = pair.initiatorCount * 10 + pair.animal.value / 100;
    if (pair.initiatorCount === 3) s += 100;
    if (pair.initiatorCount === 2) s += 30;
    if (!best || s > bestS) { best = pair; bestS = s; }
  });

  game.revealedCard = best.animal;
  game.tradeTarget = game.players.find(p2 => p2.id === best.targetId);
  game.tradeOffers = {};
  game.tradeLocks = {};

  const maxStk = getMaxStake(p, game.tradeTarget, best.animal.name);
  game.duelStakeCount = (gc(p, best.animal.name) >= 3 && maxStk >= 2) ? 2 : ((Math.random() > 0.5 && maxStk >= 2) ? 2 : 1);

  addGameLog(room, `⚔️ ${p.avatar} challenges ${game.tradeTarget.avatar} for ${best.animal.emoji}!`, 'log-trade');

  emitGameState(room);

  setTimeout(() => {
    startDuelBidding(room);
  }, 1000);
}

// ============================================================
// END GAME
// ============================================================
function endGame(room) {
  const game = room.game;
  clearAllTimers(room);
  game.gameOver = true;
  game.phase = 'game_over';
  room.status = 'finished';

  const scores = game.players.map(p => {
    const animalDetails = [];
    let animalTotal = 0;
    ANIMALS.forEach(a => {
      const c = gc(p, a.name);
      if (c > 0) {
        const isSet = c === 4;
        const pts = a.value * c * (isSet ? 2 : 1);
        animalTotal += pts;
        animalDetails.push({ animal: a, count: c, isSet, pts });
      }
    });
    return {
      id: p.id, name: p.name, avatar: p.avatar, color: p.color,
      animalDetails, animalTotal,
      goldPts: p.money,
      total: animalTotal + p.money,
      sets: animalDetails.filter(d => d.isSet).length
    };
  }).sort((a, b) => b.total - a.total);

  const families = getFamilyDetails(game);
  const allDone = allFamiliesComplete(game);

  addGameLog(room, `🎉 Game Over! ${scores[0].avatar} ${scores[0].name} wins with ${scores[0].total} pts!`, 'log-highlight');

  emitEvent(room, 'game-over', {
    scores, families, allDone,
    winner: scores[0]
  });

  emitGameState(room);

  // Clean up room after 5 minutes
  setTimeout(() => removeRoom(room.id), 300000);
}

// ============================================================
// SOCKET.IO CONNECTION HANDLING
// ============================================================
io.on('connection', (socket) => {
  console.log(`Player connected: ${socket.id}`);

  // ---- LOBBY ----
  socket.on('create-room', (data) => {
    const room = createRoom(socket, data);
    socket.emit('room-created', { roomId: room.id, lobby: getRoomPublicState(room) });
  });

  socket.on('join-room', (data) => {
    const room = rooms.get(data.roomId);
    if (!room) { socket.emit('error-msg', { msg: 'Room not found!' }); return; }
    if (room.status !== 'lobby') { socket.emit('error-msg', { msg: 'Game already started!' }); return; }
    if (room.players.filter(p => !p.isAI).length >= room.maxPlayers) { socket.emit('error-msg', { msg: 'Room is full!' }); return; }

    // Remove AI to make space
    const aiIndex = room.players.findIndex(p => p.isAI);
    if (aiIndex !== -1) room.players.splice(aiIndex, 1);

    const slot = room.players.length;
    const usedColors = room.players.map(p => p.color);
    let color = data.color || PLAYER_COLORS[slot];
    if (usedColors.includes(color)) {
      color = PLAYER_COLORS.find(c => !usedColors.includes(c)) || PLAYER_COLORS[0];
    }

    room.players.push({
      socketId: socket.id,
      name: data.name || 'Player',
      avatar: data.avatar || ALL_AVATARS[slot],
      color: color,
      ready: false,
      isAI: false,
      aiStyle: null,
      slot: slot
    });

    socket.join(room.id);
    io.to(room.id).emit('lobby-update', getRoomPublicState(room));
    socket.emit('room-joined', { roomId: room.id, lobby: getRoomPublicState(room) });
  });

  socket.on('toggle-ready', () => {
    const room = findRoomBySocket(socket.id);
    if (!room || room.status !== 'lobby') return;

    const player = room.players.find(p => p.socketId === socket.id);
    if (player) {
      player.ready = !player.ready;
      io.to(room.id).emit('lobby-update', getRoomPublicState(room));
    }
  });

  socket.on('start-game', () => {
    const room = findRoomBySocket(socket.id);
    if (!room) return;
    if (socket.id !== room.hostId) return;
    if (room.status !== 'lobby') return;

    const humanCount = room.players.filter(p => !p.isAI).length;
    if (humanCount + (room.settings.fillWithAI ? (room.maxPlayers - humanCount) : 0) < room.minPlayers) {
      socket.emit('error-msg', { msg: `Need at least ${room.minPlayers} players!` });
      return;
    }

    startGameInRoom(room);
  });

  socket.on('update-settings', (data) => {
    const room = findRoomBySocket(socket.id);
    if (!room || socket.id !== room.hostId || room.status !== 'lobby') return;

    if (data.maxPlayers) room.maxPlayers = Math.max(3, Math.min(5, data.maxPlayers));
    if (data.fillWithAI !== undefined) room.settings.fillWithAI = data.fillWithAI;
    if (data.startingMoney) room.settings.startingMoney = Math.max(10, Math.min(500, data.startingMoney));

    io.to(room.id).emit('lobby-update', getRoomPublicState(room));
  });

  // ---- GAME ACTIONS ----
  socket.on('draw-card', () => {
    const room = findRoomBySocket(socket.id);
    if (!room || !room.game) return;
    handleDraw(room, socket.id);
  });

  socket.on('choose-action', (data) => {
    const room = findRoomBySocket(socket.id);
    if (!room || !room.game) return;
    handleChooseAction(room, socket.id, data.action);
  });

  socket.on('auction-bid', (data) => {
    const room = findRoomBySocket(socket.id);
    if (!room || !room.game) return;
    handlePlayerBid(room, socket.id, data.increment);
  });

  socket.on('auction-pass', () => {
    const room = findRoomBySocket(socket.id);
    if (!room || !room.game) return;
    handlePlayerPass(room, socket.id);
  });

  socket.on('counter-buy', () => {
    const room = findRoomBySocket(socket.id);
    if (!room || !room.game) return;
    handleCounterBuy(room, socket.id);
  });

  socket.on('decline-counter-buy', () => {
    const room = findRoomBySocket(socket.id);
    if (!room || !room.game) return;
    handleDeclineCounterBuy(room, socket.id);
  });

  socket.on('next-turn', () => {
    const room = findRoomBySocket(socket.id);
    if (!room || !room.game) return;
    nextTurn(room);
  });

  socket.on('select-duel-target', (data) => {
    const room = findRoomBySocket(socket.id);
    if (!room || !room.game) return;
    handleSelectDuelTarget(room, socket.id, data.targetId);
  });

  socket.on('select-stake', (data) => {
    const room = findRoomBySocket(socket.id);
    if (!room || !room.game) return;
    handleStakeSelection(room, socket.id, data.stake);
  });

  socket.on('duel-lock-in', (data) => {
    const room = findRoomBySocket(socket.id);
    if (!room || !room.game) return;
    handleDuelLockIn(room, socket.id, data.bidAmount);
  });

  socket.on('trade-only-pick-animal', (data) => {
    const room = findRoomBySocket(socket.id);
    if (!room || !room.game) return;
    handleTradeOnlyPickAnimal(room, socket.id, data.animalName);
  });

  socket.on('trade-only-pick-target', (data) => {
    const room = findRoomBySocket(socket.id);
    if (!room || !room.game) return;
    handleTradeOnlyPickTarget(room, socket.id, data.targetId);
  });

  socket.on('play-again', () => {
    const room = findRoomBySocket(socket.id);
    if (!room) return;
    if (socket.id !== room.hostId) return;

    // Reset room to lobby
    room.status = 'lobby';
    room.game = null;
    room.players = room.players.filter(p => !p.isAI);
    room.players.forEach(p => p.ready = false);
    clearAllTimers(room);

    io.to(room.id).emit('lobby-update', getRoomPublicState(room));
    io.to(room.id).emit('back-to-lobby');
  });

  // ---- DISCONNECT ----
  socket.on('disconnect', () => {
    console.log(`Player disconnected: ${socket.id}`);
    const room = findRoomBySocket(socket.id);
    if (!room) return;

    if (room.status === 'lobby') {
      room.players = room.players.filter(p => p.socketId !== socket.id);
      if (room.players.length === 0) {
        removeRoom(room.id);
      } else {
        if (room.hostId === socket.id) {
          const newHost = room.players.find(p => !p.isAI);
          if (newHost) room.hostId = newHost.socketId;
        }
        io.to(room.id).emit('lobby-update', getRoomPublicState(room));
      }
    } else if (room.status === 'playing') {
      // Replace disconnected player with AI
      const player = room.players.find(p => p.socketId === socket.id);
      if (player) {
        const gamePlayer = room.game.players.find(p => p.socketId === socket.id);
        if (gamePlayer) {
          gamePlayer.isAI = true;
          gamePlayer.aiStyle = AI_STYLES[Math.floor(Math.random() * AI_STYLES.length)];
          gamePlayer.socketId = `ai_dc_${Date.now()}`;

          player.isAI = true;
          player.aiStyle = gamePlayer.aiStyle;
          player.socketId = gamePlayer.socketId;

          addGameLog(room, `⚠️ ${player.name} disconnected — AI takes over`, 'log-highlight');
          emitGameState(room);

          // If it was their turn, AI takes over
          const cp = currentPlayer(room.game);
          if (cp.id === gamePlayer.id) {
            if (room.game.phase === 'draw') aiTurn(room);
            else if (room.game.phase === 'choose_action') aiChooseAction(room, cp);
            else if (room.game.phase === 'trade_offer') {
              if (!room.game.tradeLocks[cp.id]) {
                aiTradeOffer(room, cp);
                room.game.tradeLocks[cp.id] = true;
                emitGameState(room);
                checkBothLocked(room);
              }
            }
          }
        }
      }
    }
  });
});

// ============================================================
// START SERVER
// ============================================================
server.listen(PORT, () => {
  console.log(`🐄 You're Bluffing! server running on port ${PORT}`);
  console.log(`🌐 Open http://localhost:${PORT}`);
});