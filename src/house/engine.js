// The house party version of the rules (HOUSE_RULES.md) as a state machine.
// Same shape as the classic engine: createGame, applyInput, todo, waitingFor, viewFor.
// The state is plain JSON, so the host can save it and send views of it to players.

import { shuffle, rollDie, randomInt } from '../engine/rng.js';
import { CHARACTERS, characterById, TRAITS, BUTTERFLY } from './characters.js';

export const ROOMS = ['dance', 'chat', 'drink', 'food'];
export const ACTIONS = ['dance', 'chat', 'drink', 'food', 'door', 'star'];
export const DIE_FACES = ['dance', 'chat', 'drink', 'food', 'door', 'star'];
export const TOKENS = ['dance', 'chat', 'drink', 'food'];
export const TURNS = 5;
export const WIN = 10;
export const MAX_BID = 2;
export const MAX_FRIENDS = 12;
export const START_FRIENDS = 3;
export const SERVING = 2; // bar and kitchen give 2 each
export const SICK_LIMIT = 3;
export const TIMES = ['8 PM', '10 PM', '12 AM', '2 AM', '4 AM', '6 AM'];
export const COLORS = ['#ff5d8f', '#4cc9f0', '#ffd23f', '#7bd88f', '#b388ff'];

export const ROOM_NAME = { dance: 'Dance floor', chat: 'Couch', drink: 'Bar', food: 'Kitchen' };
export const ACTION_NAME = { dance: 'Dance', chat: 'Chat', drink: 'Drink', food: 'Eat', door: 'Bring a friend', star: 'Do your thing' };
export const ICON = { dance: '💃', chat: '💬', drink: '🍺', food: '🍕', door: '🚪', star: '⭐' };

export const EVENTS = [
  { id: 'pizza', emoji: '🍕', name: 'Pizza delivery', text: 'Add 4 🍕 to the kitchen.' },
  { id: 'refill', emoji: '🍻', name: 'Drink refill', text: 'Add 4 🍺 to the bar.' },
  { id: 'frenzy', emoji: '💃', name: 'Dance floor frenzy', text: 'The dance floor has no limit: take 1 💃 for each dancer.' },
  { id: 'karaoke', emoji: '🎤', name: 'Karaoke night', text: 'The couch gives 3 💬 each instead of 2.' },
  { id: 'silence', emoji: '😶', name: 'Awkward silence', text: 'The couch needs 3 or more people to score.' },
  { id: 'spilled', emoji: '🫗', name: 'Spilled drinks', text: 'Remove half of the 🍺 from the bar, rounded up.' },
  { id: 'guest', emoji: '😮', name: 'Surprise guest', text: 'A new friend arrives at the door.' },
  { id: 'slow', emoji: '🕺', name: 'Slow dance', text: 'If exactly 2 characters dance, they take 3 💃 each.' },
  { id: 'neighbour', emoji: '👮', name: 'Neighbour complaint', text: 'The dance floor gives at most 1 💃 each.' },
  { id: 'banger', emoji: '🎶', name: 'The DJ drops a banger', text: "Free friends don't roll: they all go to the dance floor." },
];
export const eventById = (id) => EVENTS.find((e) => e.id === id) ?? null;

export class RuleError extends Error {}
const fail = (msg) => {
  throw new RuleError(msg);
};

const emptyTokens = () => ({ dance: 0, chat: 0, drink: 0, food: 0 });
export const total = (t) => TOKENS.reduce((n, k) => n + (t[k] ?? 0), 0);
const log = (s, text) => s.log.push({ turn: s.turn, text });

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

/**
 * @param {object} o
 * @param {{id: string, name: string}[]} o.seats  the people playing, 1 to 5
 * @param {number} [o.seed]
 * @param {Record<string, string|{name: string, trait: string}>} [o.characters]  pre-pick characters (for tests)
 */
export function createGame({ seats, seed = Date.now(), characters = {} }) {
  if (!seats?.length || seats.length > 5) fail('A party needs 1 to 5 players.');
  if (new Set(seats.map((x) => x.id)).size !== seats.length) fail('Seat ids must be unique.');
  const s = {
    variant: 'house',
    version: 0,
    rng: seed >>> 0,
    phase: 'setup',
    turn: 0,
    seats: seats.map((x) => ({ id: x.id, name: x.name })),
    players: [],
    chosen: {},
    friends: [],
    friendBag: [],
    nextFriend: 1,
    supply: { drink: 0, food: 0 },
    eventDeck: [],
    eventId: null,
    picks: {},
    ready: [],
    pending: null,
    td: null,
    winners: null,
    log: [],
  };
  s.eventDeck = shuffle(s, EVENTS.map((e) => e.id));
  for (const [seat, ch] of Object.entries(characters)) chooseCharacter(s, seat, typeof ch === 'string' ? { cardId: ch } : { custom: ch });
  maybeBegin(s);
  return s;
}

function chooseCharacter(s, seat, { cardId, custom }) {
  if (s.chosen[seat]) fail('You already have a character.');
  if (cardId) {
    const card = characterById(cardId);
    if (!card) fail('Unknown character.');
    if (Object.values(s.chosen).some((x) => x.cardId === cardId)) fail('Someone is already playing that character.');
    s.chosen[seat] = { cardId, name: card.name, trait: card.trait, gold: !!card.gold };
  } else {
    const name = String(custom?.name ?? '').trim().slice(0, 20);
    if (!name) fail('Give your character a name.');
    if (!TRAITS.includes(custom?.trait)) fail('Pick 🦋 or 🌿.');
    s.chosen[seat] = { cardId: null, name, trait: custom.trait, gold: false };
  }
}

function maybeBegin(s) {
  if (s.phase !== 'setup' || s.seats.some((x) => !s.chosen[x.id])) return;
  s.players = s.seats.map((seat, i) => ({
    id: seat.id,
    seat: seat.id,
    playerName: seat.name,
    ...s.chosen[seat.id],
    color: COLORS[i % COLORS.length],
    tokens: { ...emptyTokens(), chat: 1 },
    sick: 0,
  }));
  // Friends are characters too: they come from the cards nobody picked.
  const taken = new Set(s.players.map((p) => p.cardId).filter(Boolean));
  s.friendBag = shuffle(s, CHARACTERS.filter((c) => !taken.has(c.id)).map((c) => c.id));
  for (let i = 0; i < START_FRIENDS; i++) addFriend(s, { joinedTurn: 0, gifts: false });
  const chars = s.players.length + s.friends.length;
  s.supply = { drink: 2 * chars, food: 2 * chars };
  s.turn = 1;
  log(s, '🎉 The party starts at 8 PM.');
  startTurn(s);
}

/**
 * A friend joins: draw a character card for them. Every friend is their own character with their
 * own tokens, and can win like a player. New friends bring 2 🍺 and 1 🍕.
 * Returns the friend, or null if the house is full.
 */
function addFriend(s, { joinedTurn = s.turn, gifts = true } = {}) {
  if (!s.friendBag.length || s.friends.length >= MAX_FRIENDS) return null;
  const card = characterById(s.friendBag.shift());
  const f = { id: `f${s.nextFriend++}`, cardId: card.id, name: card.name, trait: card.trait, gold: !!card.gold, tokens: emptyTokens(), sick: 0, joinedTurn };
  s.friends.push(f);
  if (gifts) {
    s.supply.drink += 2;
    s.supply.food += 1;
  }
  return f;
}

// ---------------------------------------------------------------------------
// Turns
// ---------------------------------------------------------------------------

export const ev = (s) => (s.eventId ? eventById(s.eventId) : null);
const has = (s, id) => s.eventId === id;

function startTurn(s) {
  s.td = { rooms: {}, actions: {}, bids: {}, pulls: {}, rolls: {}, arrived: [], stars: [], gains: {}, offers: {}, sick: [], start: {} };
  for (const c of [...s.players, ...s.friends]) s.td.start[c.id] = total(c.tokens);
  s.eventId = s.eventDeck.shift() ?? null;
  const e = ev(s);
  if (e) log(s, `${e.emoji} ${TIMES[s.turn - 1]}: ${e.name}. ${e.text}`);
  if (has(s, 'pizza')) s.supply.food += 4;
  if (has(s, 'refill')) s.supply.drink += 4;
  if (has(s, 'spilled')) s.supply.drink -= Math.ceil(s.supply.drink / 2);
  if (has(s, 'guest')) {
    const f = addFriend(s);
    if (f) {
      s.td.arrived.push(f.id);
      log(s, `😮 A surprise guest walks in: ${label(f)}.`);
    }
  }
  s.picks = {};
  s.ready = [];
  s.pending = null;
  s.phase = 'pick';
}

/** Friends who can act this turn (they arrived on an earlier turn). */
export const presentFriends = (s) => s.friends.filter((f) => f.joinedTurn < s.turn);
export const player = (s, id) => s.players.find((p) => p.id === id) ?? null;
export const friend = (s, id) => s.friends.find((f) => f.id === id) ?? null;
/** A character in the house: a player or a friend. Each has their own tokens. */
const holder = (s, id) => player(s, id) ?? friend(s, id);
export const traitOf = (s, id) => (player(s, id) ?? friend(s, id)).trait;
export const nameOf = (s, id) => holder(s, id)?.name ?? 'a friend';
const label = (f) => `${f.name} ${f.trait === BUTTERFLY ? '🦋' : '🌿'}`;

const canServe = (s, room, extra = 1) => (room === 'drink' || room === 'food' ? s.supply[room] >= SERVING * extra : true);

function occupants(s, room) {
  return Object.entries(s.td.rooms).filter(([, r]) => r === room).map(([id]) => id);
}

function resolve(s) {
  const td = s.td;
  for (const p of s.players) {
    const { action, bid } = s.picks[p.id];
    td.actions[p.id] = action;
    td.bids[p.id] = bid;
    if (ROOMS.includes(action)) td.rooms[p.id] = action;
  }
  log(s, `👀 Reveal: ${s.players.map((p) => `${p.name} ${ICON[td.actions[p.id]]}${td.bids[p.id] ? ` with ${td.bids[p.id]} in hand` : ''}`).join(', ')}.`);

  // Pull friends: highest bid first, ties to fewer tokens, then around again for second tokens.
  // Each puller picks a friend and sends them to any room. Each friend costs 1 token, given to that friend.
  const bidders = s.players
    .filter((p) => td.bids[p.id] > 0)
    .sort((a, b) => td.bids[b.id] - td.bids[a.id] || total(a.tokens) - total(b.tokens));
  const queue = [];
  for (let round = 1; round <= MAX_BID; round++) for (const p of bidders) if (td.bids[p.id] >= round) queue.push(p.id);
  s.pending = { type: 'pull', queue, free: presentFriends(s).map((f) => f.id) };
  nextPull(s);
}

/** Skip pulls nobody can make; when the pulls are done, the rest of the hour plays out. */
function nextPull(s) {
  const q = s.pending;
  while (q.queue.length && (!q.free.length || total(player(s, q.queue[0]).tokens) < 1)) q.queue.shift();
  if (q.queue.length) {
    s.phase = 'pull';
    return;
  }
  afterPulls(s, q.free);
}

function afterPulls(s, free) {
  const td = s.td;
  s.pending = null;
  // Free friends roll a room die each (or all dance, when the DJ drops a banger).
  for (const fid of free) {
    const face = has(s, 'banger') ? 'dance' : DIE_FACES[randomInt(s, 6)];
    td.rolls[fid] = face;
    if (ROOMS.includes(face)) {
      if (canServe(s, face)) td.rooms[fid] = face;
      else td.stars.push(fid);
    } else if (face === 'door') {
      const f = addFriend(s);
      if (f) {
        td.arrived.push(f.id);
        gain(s, fid, 'chat', 1);
        log(s, `🚪 ${nameOf(s, fid)} brings a friend of their own: ${label(f)}.`);
      }
    } else td.stars.push(fid);
  }

  // The door: each player who picked it brings a new friend and takes 1 💬.
  for (const p of s.players.filter((x) => td.actions[x.id] === 'door')) {
    const f = addFriend(s);
    if (f) {
      td.arrived.push(f.id);
      p.tokens.chat++;
      td.gains[p.id] = { ...(td.gains[p.id] ?? {}), chat: (td.gains[p.id]?.chat ?? 0) + 1 };
      log(s, `🚪 ${p.name} brings a new friend: ${label(f)}. They bring 2 🍺 and 1 🍕.`);
    } else log(s, `🚪 ${p.name} goes to the door, but the house is full.`);
  }

  // Do your thing: everyone with ⭐ moves at once, by the room counts so far.
  const movers = [...s.players.filter((p) => td.actions[p.id] === 'star').map((p) => p.id), ...td.stars];
  td.stars = movers;
  const counts = Object.fromEntries(ROOMS.map((r) => [r, occupants(s, r).length]));
  const open = ROOMS.filter((r) => canServe(s, r));
  const ties = {};
  for (const id of movers) {
    const want = traitOf(s, id) === BUTTERFLY ? Math.max(...open.map((r) => counts[r])) : Math.min(...open.map((r) => counts[r]));
    const best = open.filter((r) => counts[r] === want);
    if (best.length === 1) td.rooms[id] = best[0];
    else if (player(s, id)) ties[id] = best;
    else td.rooms[id] = best[randomInt(s, best.length)]; // a friend rerolls until it hits one of them
  }
  if (Object.keys(ties).length) {
    s.phase = 'tie';
    s.pending = { type: 'tie', ties, answered: {} };
    return;
  }
  score(s);
}

/** Pay a token: the kind you have most of (food, chat, dance, then drink on a tie). */
function payToken(t) {
  const kind = ['food', 'chat', 'dance', 'drink'].reduce((best, k) => (t[k] > t[best] ? k : best), 'food');
  t[kind]--;
  return kind;
}

function gain(s, id, kind, n) {
  if (!n) return;
  const h = holder(s, id);
  if (kind === 'drink') drink(s, id, n);
  else h.tokens[kind] += n;
  const g = (s.td.gains[id] ??= {});
  g[kind] = (g[kind] ?? 0) + n;
}

/** Take drinks one at a time. Above the limit, roll: sick on drinks − food − 3 or less. */
export function drink(s, id, n) {
  const h = holder(s, id);
  for (let i = 0; i < n; i++) {
    h.tokens.drink++;
    const over = h.tokens.drink - h.tokens.food - SICK_LIMIT;
    if (over > 0) {
      const roll = rollDie(s);
      if (roll <= over) {
        h.tokens.drink = 0;
        h.tokens.food = 0;
        h.sick++;
        s.td.sick.push(id);
        log(s, `🤢 ${nameOf(s, id)} had one too many (rolled ${roll}) and loses all their 🍺 and 🍕.`);
        return;
      }
    }
  }
}

function score(s) {
  const td = s.td;
  s.pending = null;
  // Kitchen first: food soaks up drinks.
  for (const room of ['food', 'drink']) {
    const here = occupants(s, room);
    if (!here.length) continue;
    if (s.supply[room] >= SERVING * here.length) {
      s.supply[room] -= SERVING * here.length;
      for (const id of here) gain(s, id, room, SERVING);
    } else log(s, `😬 Not enough ${ICON[room]} for everyone at the ${ROOM_NAME[room].toLowerCase()}, so nobody gets any.`);
  }
  const dancers = occupants(s, 'dance');
  if (dancers.length) {
    let each = Math.min(dancers.length, 3);
    if (has(s, 'frenzy')) each = dancers.length;
    if (has(s, 'neighbour')) each = 1;
    if (has(s, 'slow') && dancers.length === 2) each = 3;
    for (const id of dancers) gain(s, id, 'dance', each);
  }
  const chatters = occupants(s, 'chat');
  if (chatters.length >= (has(s, 'silence') ? 3 : 2)) {
    for (const id of chatters) gain(s, id, 'chat', has(s, 'karaoke') ? 3 : 2);
  } else if (chatters.length) log(s, '💬 Nobody to talk to on the couch.');

  // Rounds at the bar: players there may give a token to another character at the bar.
  const atBar = occupants(s, 'drink');
  const givers = atBar.filter((id) => {
    const p = player(s, id);
    return p && atBar.length > 1 && (p.tokens.drink > 0 || p.tokens.food > 0);
  });
  if (givers.length) {
    s.phase = 'offer';
    s.pending = { type: 'offer', givers, answered: {} };
    return;
  }
  summary(s);
}

function settleOffers(s) {
  const answers = s.pending.answered;
  const toPlayers = [];
  for (const [from, o] of Object.entries(answers)) {
    if (!o) continue;
    if (player(s, o.target)) toPlayers.push({ from, ...o });
    else {
      const f = friend(s, o.target);
      const accept = f.trait === BUTTERFLY;
      log(s, `${accept ? '🥂' : '🙅'} ${player(s, from).name} offers ${f.name} ${ICON[o.kind]}: ${accept ? 'they gladly accept' : 'they politely refuse'}.`);
      if (accept) give(s, from, o.target, o.kind);
    }
  }
  if (toPlayers.length) {
    s.phase = 'respond';
    s.pending = { type: 'respond', offers: toPlayers, answered: {} };
    return;
  }
  summary(s);
}

function give(s, from, to, kind) {
  const p = player(s, from);
  if (p.tokens[kind] < 1) return;
  p.tokens[kind]--;
  const g = (s.td.gains[from] ??= {});
  g[kind] = (g[kind] ?? 0) - 1;
  gain(s, to, kind, 1);
}

function summary(s) {
  s.pending = null;
  s.phase = 'summary';
  s.ready = [];
  s.td.delta = {};
  for (const c of [...s.players, ...s.friends]) s.td.delta[c.id] = total(c.tokens) - (s.td.start[c.id] ?? 0);
}

function endTurn(s) {
  s.turn += 1;
  if (s.turn > TURNS) return finish(s);
  startTurn(s);
}

/** The party is over: everyone with enough tokens wins, players and friends alike. */
function finish(s, { early = false } = {}) {
  s.phase = 'over';
  s.td = null;
  s.eventId = null;
  s.pending = null;
  s.winners = [...s.players, ...s.friends].filter((c) => total(c.tokens) >= WIN).map((c) => c.id);
  const names = s.winners.map((id) => nameOf(s, id));
  const result = names.length ? `Best night ever for ${names.join(', ')}.` : `Nobody reached ${WIN} tokens.`;
  log(s, early ? `🌙 The party ended early. ${result}` : `🌅 6 AM. The party is over! ${result}`);
}

/**
 * The host ends the party early (not a player input, so only the host's device can call it).
 * Scores so far stand: anyone who already has enough tokens wins.
 */
export function endEarly(s) {
  if (s.phase === 'over') return s;
  s.endedEarly = { turn: Math.min(s.turn, TURNS) };
  finish(s, { early: true });
  s.version += 1;
  return s;
}

// ---------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------

export function applyInput(s, seat, input) {
  if (!s.seats.some((x) => x.id === seat)) fail('Unknown seat.');
  const h = HANDLERS[input?.type];
  if (!h) fail(`Unknown input ${input?.type}.`);
  h(s, seat, input);
  s.version += 1;
  return s;
}

const HANDLERS = {
  pull(s, seat, { friend: fid, room }) {
    if (s.phase !== 'pull' || s.pending.queue[0] !== seat) fail('It is not your turn to pull a friend.');
    if (!s.pending.free.includes(fid)) fail('That friend is not free.');
    if (!ROOMS.includes(room)) fail('Send them to a room.');
    const p = player(s, seat);
    const kind = payToken(p.tokens);
    const g = (s.td.gains[seat] ??= {});
    g[kind] = (g[kind] ?? 0) - 1;
    gain(s, fid, kind, 1);
    s.pending.free = s.pending.free.filter((x) => x !== fid);
    s.pending.queue.shift();
    (s.td.pulls[seat] ??= []).push(fid);
    s.td.rooms[fid] = room;
    log(s, `🤝 ${p.name} treats ${nameOf(s, fid)} to ${ICON[kind]} and sends them to the ${ROOM_NAME[room].toLowerCase()}.`);
    nextPull(s);
  },

  character(s, seat, { cardId, custom }) {
    if (s.phase !== 'setup') fail('Characters are already chosen.');
    chooseCharacter(s, seat, { cardId, custom });
    maybeBegin(s);
  },

  act(s, seat, { action, bid = 0 }) {
    if (s.phase !== 'pick') fail('It is not time to pick.');
    if (s.picks[seat]) fail('You already picked.');
    if (!ACTIONS.includes(action)) fail('Unknown action.');
    if (!Number.isInteger(bid) || bid < 0 || bid > MAX_BID) fail(`Bid 0 to ${MAX_BID}.`);
    if (bid > total(player(s, seat).tokens)) fail("You can't hide more tokens than you have.");
    s.picks[seat] = { action, bid };
    if (s.players.every((p) => s.picks[p.id])) resolve(s);
  },

  tie(s, seat, { room }) {
    if (s.phase !== 'tie') fail('There is no tie to break.');
    const options = s.pending.ties[seat];
    if (!options || seat in s.pending.answered) fail('Nothing to choose.');
    if (!options.includes(room)) fail('Pick one of the tied rooms.');
    s.pending.answered[seat] = room;
    s.td.rooms[seat] = room;
    if (Object.keys(s.pending.ties).every((id) => id in s.pending.answered)) score(s);
  },

  offer(s, seat, { target = null, kind = null }) {
    if (s.phase !== 'offer' || !s.pending.givers.includes(seat)) fail('You have nothing to offer right now.');
    if (seat in s.pending.answered) fail('You already decided.');
    if (target !== null) {
      if (target === seat || s.td.rooms[target] !== 'drink') fail('You can only treat someone at the bar with you.');
      if (!['drink', 'food'].includes(kind) || player(s, seat).tokens[kind] < 1) fail('Give one of your own 🍺 or 🍕.');
    }
    s.pending.answered[seat] = target === null ? null : { target, kind };
    if (s.pending.givers.every((id) => id in s.pending.answered)) settleOffers(s);
  },

  respond(s, seat, { from, accept }) {
    if (s.phase !== 'respond') fail('Nobody is offering you anything.');
    const o = s.pending.offers.find((x) => x.target === seat && x.from === from);
    if (!o || from in s.pending.answered) fail('No such offer.');
    s.pending.answered[from] = !!accept;
    log(s, `${accept ? '🥂' : '🙅'} ${player(s, seat).name} ${accept ? 'accepts' : 'refuses'} ${player(s, from).name}'s ${ICON[o.kind]}.`);
    if (accept) give(s, from, seat, o.kind);
    if (s.pending.offers.every((x) => x.from in s.pending.answered)) summary(s);
  },

  next(s, seat) {
    if (s.phase !== 'summary') fail('The hour is not over yet.');
    if (!s.ready.includes(seat)) s.ready.push(seat);
    if (s.seats.every((x) => s.ready.includes(x.id))) endTurn(s);
  },
};

// ---------------------------------------------------------------------------
// What a seat still has to do, and what it may see
// ---------------------------------------------------------------------------

export function todo(s, seat) {
  switch (s.phase) {
    case 'setup':
      return s.chosen[seat] ? [] : [{ type: 'character', taken: Object.values(s.chosen).map((x) => x.cardId).filter(Boolean) }];
    case 'pick':
      return s.picks[seat] ? [] : [{ type: 'act', maxBid: Math.min(MAX_BID, total(player(s, seat).tokens)) }];
    case 'pull':
      return s.pending.queue[0] === seat ? [{ type: 'pull', friends: s.pending.free, rooms: ROOMS }] : [];
    case 'tie':
      return s.pending.ties[seat] && !(seat in s.pending.answered) ? [{ type: 'tie', rooms: s.pending.ties[seat] }] : [];
    case 'offer': {
      if (!s.pending.givers.includes(seat) || seat in s.pending.answered) return [];
      const p = player(s, seat);
      const targets = occupants(s, 'drink').filter((id) => id !== seat);
      return [{ type: 'offer', targets, kinds: ['drink', 'food'].filter((k) => p.tokens[k] > 0) }];
    }
    case 'respond':
      return s.pending.offers.filter((o) => o.target === seat && !(o.from in s.pending.answered)).map((o) => ({ type: 'respond', from: o.from, kind: o.kind }));
    case 'summary':
      return s.ready.includes(seat) ? [] : [{ type: 'next' }];
    default:
      return [];
  }
}

export function waitingFor(s) {
  return s.seats.filter((x) => todo(s, x.id).length).map((x) => x.id);
}

/** Hidden from a seat: the decks, the random seed, and other players' picks and bids before the reveal. */
export function viewFor(s, seat) {
  const v = JSON.parse(JSON.stringify(s));
  delete v.rng;
  v.eventDeck = s.eventDeck.length;
  v.friendBag = s.friendBag.length;
  v.picks = Object.fromEntries(Object.entries(s.picks).map(([id, p]) => [id, id === seat ? p : 'hidden']));
  v.me = seat;
  v.todo = seat ? todo(s, seat) : [];
  v.waitingFor = waitingFor(s);
  return v;
}

export function autoMove(s, t) {
  switch (t.type) {
    case 'character': {
      const free = ['maria', 'bea', 'paolo', 'eren', 'arijit', 'sid'].find((id) => !t.taken.includes(id));
      return { type: 'character', cardId: free };
    }
    case 'act': return { type: 'act', action: 'chat', bid: 0 };
    case 'pull': return { type: 'pull', friend: t.friends[0], room: 'chat' };
    case 'tie': return { type: 'tie', room: t.rooms[0] };
    case 'offer': return { type: 'offer', target: null };
    case 'respond': return { type: 'respond', from: t.from, accept: false };
    case 'next': return { type: 'next' };
    default: throw new Error(`No automatic move for ${t.type}`);
  }
}
