// Screens for the house party version. Pure functions: view in, HTML string out.
// Buttons carry data-* attributes; main.js turns clicks into inputs.

import { CHARACTERS, characterById, TRAIT_ICON, TRAIT_NAME, TRAIT_MOVE } from './characters.js';
import { ROOMS, ROOM_NAME, ACTION_NAME, ICON, TIMES, TURNS, WIN, MAX_BID, SICK_LIMIT, eventById, total } from './engine.js';

export const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const input = (o) => `data-input='${esc(JSON.stringify(o))}'`;

// ---------------------------------------------------------------- pictures

function hash(str) {
  let h = 2166136261;
  for (const ch of String(str)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}
const SKIN = ['#ffdbac', '#f9d2a8', '#f1c27d', '#e0ac69', '#c68642', '#a0663c', '#8d5524', '#6b3e26'];
const HAIR = ['#2b1b10', '#4a2c1a', '#7a4a2a', '#c58b4f', '#e6c27a', '#d9534f', '#3b3b3b', '#7d5ba6', '#f2f2f2'];
const BG = ['#ffd6e5', '#cdeffd', '#fff1b3', '#d4f5dc', '#e6dcff', '#ffe2c6'];

/** A little cartoon face, the same for the same name every time. */
export function face(seed, { size = 48, ring = null, gold = false, title = '' } = {}) {
  const h = hash(seed);
  const pick = (list, shift) => list[(h >>> shift) % list.length];
  const skin = pick(SKIN, 0);
  const hair = pick(HAIR, 5);
  const bg = pick(BG, 9);
  const style = (h >>> 13) % 5;
  const mouth = (h >>> 17) % 3;
  const glasses = (h >>> 20) % 5 === 0;
  const hairBack = style === 1 ? `<path d="M13 30 Q12 54 22 56 L42 56 Q52 54 51 30 Z" fill="${hair}"/>` : '';
  const hairTop = [
    `<path d="M14 30 Q15 12 32 12 Q49 12 50 30 Q44 22 32 22 Q20 22 14 30 Z" fill="${hair}"/>`,
    `<path d="M13 32 Q13 11 32 11 Q51 11 51 32 Q46 20 32 20 Q18 20 13 32 Z" fill="${hair}"/>`,
    `<circle cx="32" cy="9" r="7" fill="${hair}"/><path d="M15 29 Q16 14 32 14 Q48 14 49 29 Q43 21 32 21 Q21 21 15 29 Z" fill="${hair}"/>`,
    `${[16, 22, 28, 34, 40, 46].map((x) => `<circle cx="${x}" cy="${x % 12 ? 17 : 15}" r="6" fill="${hair}"/>`).join('')}`,
    `<path d="M28 6 L36 6 L35 22 L29 22 Z" fill="${hair}"/>`,
  ][style];
  const smile = [
    '<path d="M25 41 Q32 48 39 41" stroke="#3a2318" stroke-width="2.4" fill="none" stroke-linecap="round"/>',
    '<path d="M25 40 Q32 50 39 40 Z" fill="#7a2230"/>',
    '<circle cx="32" cy="43" r="3" fill="#7a2230"/>',
  ][mouth];
  const specs = glasses
    ? '<g stroke="#222" stroke-width="1.8" fill="rgba(255,255,255,.25)"><circle cx="25" cy="33" r="5"/><circle cx="39" cy="33" r="5"/><path d="M30 33 L34 33"/></g>'
    : '';
  const border = gold ? '#f5c542' : ring;
  return `<svg class="face" width="${size}" height="${size}" viewBox="0 0 64 64" role="img" aria-label="${esc(title)}">
    <circle cx="32" cy="32" r="31" fill="${bg}" ${border ? `stroke="${border}" stroke-width="4"` : ''}/>
    ${hairBack}
    <circle cx="32" cy="35" r="17" fill="${skin}"/>
    ${hairTop}
    <circle cx="25.5" cy="33" r="2.3" fill="#2a1a12"/><circle cx="38.5" cy="33" r="2.3" fill="#2a1a12"/>
    <circle cx="22" cy="39" r="2.6" fill="#ff7aa2" opacity=".45"/><circle cx="42" cy="39" r="2.6" fill="#ff7aa2" opacity=".45"/>
    ${specs}${smile}
  </svg>`;
}

// ---------------------------------------------------------------- helpers

const me = (v) => (v.me ? v.players.find((p) => p.id === v.me) ?? null : null);
const playerById = (v, id) => v.players.find((p) => p.id === id) ?? null;
const friendById = (v, id) => v.friends.find((f) => f.id === id) ?? null;
const charById = (v, id) => playerById(v, id) ?? friendById(v, id);
const charName = (v, id) => charById(v, id)?.name ?? 'a friend';
const everyone = (v) => [...v.players, ...v.friends];
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

function tokenRow(t) {
  return ['dance', 'chat', 'drink', 'food'].map((k) => `<span class="tok ${t[k] ? '' : 'zero'}">${ICON[k]}${t[k]}</span>`).join('');
}

function charFace(v, id, size = 40) {
  const p = playerById(v, id);
  if (p) return face(p.cardId ?? `custom:${p.name}`, { size, ring: p.color, gold: p.gold, title: p.name });
  const f = friendById(v, id);
  return face(f?.cardId ?? `friend:${id}`, { size, ring: '#ffffff', gold: f?.gold, title: f?.name ?? 'friend' });
}

/** A pawn in the house: face, name, trait, and what they gained this hour. */
function pawn(v, id, i, { badge = '' } = {}) {
  const p = playerById(v, id);
  const f = friendById(v, id);
  const trait = p?.trait ?? f?.trait;
  const g = v.phase === 'summary' || v.phase === 'over' ? v.td?.gains?.[id] : null;
  const gains = g ? Object.entries(g).filter(([, n]) => n).map(([k, n]) => `${n > 0 ? '+' : ''}${n}${ICON[k]}`).join(' ') : '';
  const sick = v.td?.sick?.includes(id);
  return `<div class="pawn ${p ? 'pawn-player' : 'pawn-friend'} ${p && p.id === v.me ? 'pawn-me' : ''} ${sick ? 'pawn-sick' : ''}" style="--i:${i}" title="${esc(charName(v, id))}">
    ${charFace(v, id, p ? 44 : 34)}
    <span class="trait">${TRAIT_ICON[trait] ?? ''}</span>
    ${badge}
    <span class="pname">${esc(p?.id === v.me ? 'You' : charName(v, id))}</span>
    ${gains ? `<span class="gain">${esc(gains)}</span>` : ''}
    ${sick ? '<span class="sickface">🤢</span>' : ''}
  </div>`;
}

// ---------------------------------------------------------------- the house

const ROOM_RULE = {
  dance: '+1 💃 per dancer, up to 3',
  chat: '+2 💬 each with company',
  drink: '+2 🍺 each if there is enough',
  food: '+2 🍕 each if there is enough',
};

function house(v) {
  const td = v.td;
  const revealed = td && v.phase !== 'pick' && v.phase !== 'setup';
  const present = v.friends.filter((f) => f.joinedTurn < v.turn).map((f) => f.id);
  const where = {};
  if (revealed) for (const [id, r] of Object.entries(td.rooms ?? {})) (where[r] ??= []).push(id);
  const placed = new Set(Object.keys(revealed ? td.rooms ?? {} : {}));
  const atDoor = revealed
    ? [...v.players.filter((p) => !placed.has(p.id)).map((p) => p.id), ...present.filter((id) => !placed.has(id)), ...(td.arrived ?? [])]
    : [...v.players.map((p) => p.id), ...present, ...(td?.arrived ?? [])];
  const rooms = ROOMS.map((r) => {
    const ids = where[r] ?? [];
    const supply = r === 'drink' || r === 'food' ? `<span class="supply">${ICON[r]} ${v.supply[r]} left</span>` : '';
    return `<section class="room room-${r}">
      <header><span class="room-icon">${ICON[r]}</span><b>${ROOM_NAME[r]}</b>${supply}</header>
      <p class="room-rule">${ROOM_RULE[r]}</p>
      <div class="pawns">${ids.map((id, i) => pawn(v, id, i, { badge: td.pulls && Object.values(td.pulls).some((l) => l.includes(id)) ? '<span class="pulled">🤝</span>' : td.stars?.includes(id) ? '<span class="pulled">⭐</span>' : '' })).join('') || '<span class="empty">empty</span>'}</div>
    </section>`;
  }).join('');
  const doorLabel = revealed ? 'At the door' : 'Deciding where to go…';
  const doorPawns = atDoor.map((id, i) => {
    const chosen = !revealed && v.picks?.[id];
    const isNew = td?.arrived?.includes(id);
    return pawn(v, id, i, { badge: chosen ? '<span class="pulled ok">✓</span>' : isNew ? '<span class="pulled">✨</span>' : '' });
  }).join('');
  return `<section class="house" aria-label="The house">
    <div class="rooms">${rooms}</div>
    <section class="room room-door"><header><span class="room-icon">🚪</span><b>${doorLabel}</b><span class="supply">${plural(v.friends.length, 'friend')} in the house</span></header>
      <div class="pawns">${doorPawns || '<span class="empty">nobody</span>'}</div></section>
  </section>`;
}

function coaster(v, c) {
  const t = total(c.tokens);
  const isPlayer = !!playerById(v, c.id);
  const who = isPlayer ? (c.id === v.me ? 'you' : c.playerName) : 'friend';
  return `<div class="coaster ${c.id === v.me ? 'mine' : ''} ${isPlayer ? '' : 'friend-coaster'}">
    <button class="coaster-face" data-show-char="${esc(c.cardId ?? '')}" data-custom="${esc(c.cardId ? '' : `${c.name}|${c.trait}`)}">${charFace(v, c.id, isPlayer ? 36 : 30)}</button>
    <div class="coaster-main"><b>${esc(c.name)}</b> <small>${esc(who)} · ${TRAIT_ICON[c.trait]}</small>
      <div class="toks">${tokenRow(c.tokens)}</div>
      <div class="bar"><span style="width:${Math.min(100, (100 * t) / WIN)}%"></span></div></div>
    <div class="score">${t}<small>/${WIN}</small></div>
  </div>`;
}

function coasters(v) {
  const friends = v.friends.slice().sort((a, b) => total(b.tokens) - total(a.tokens));
  return `<section class="coasters"><h4>Coasters</h4>${v.players.map((p) => coaster(v, p)).join('')}
    ${friends.length ? `<h4>Friends <small>${plural(friends.length, 'friend')} in the house. They can win too.</small></h4><div class="friend-coasters">${friends.map((f) => coaster(v, f)).join('')}</div>` : ''}
  </section>`;
}

// ---------------------------------------------------------------- the controls

export function characterCard(c, { button = '', compact = false } = {}) {
  return `<article class="hcard ${c.gold ? 'hcard-gold' : ''} hcard-${c.trait} ${compact ? 'compact' : ''}">
    ${c.gold ? '<div class="shine"></div>' : ''}
    <div class="hcard-pic">${face(c.id, { size: compact ? 56 : 96, gold: c.gold, title: c.name })}</div>
    <h3>${esc(c.name)}</h3>
    <p class="caption">“${esc(c.caption)}”</p>
    <p class="trait-line">${TRAIT_ICON[c.trait]} ${TRAIT_NAME[c.trait]}</p>
    ${compact ? '' : `<p class="trait-move">⭐ Do your thing: ${TRAIT_MOVE[c.trait].toLowerCase()}.</p>`}
    ${button}
  </article>`;
}

function characterPanel(v, t, ui) {
  const filter = ui.charFilter ?? 'all';
  const list = CHARACTERS.filter((c) => filter === 'all' || c.trait === filter);
  const cards = list.map((c) => {
    const taken = t.taken.includes(c.id);
    return `<button class="pick-char ${taken ? 'taken' : ''}" ${taken ? 'disabled' : input({ type: 'character', cardId: c.id })}>${characterCard(c, { compact: true })}${taken ? '<span class="taken-tag">taken</span>' : ''}</button>`;
  }).join('');
  const tab = (id, label) => `<button class="chip-tab ${filter === id ? 'on' : ''}" data-char-filter="${id}">${label}</button>`;
  return `<div class="panel"><h2>Who are you tonight?</h2>
    <p class="muted">Pick anyone, or make up your own character.</p>
    <form class="custom-char" data-form="house-custom">
      <input name="name" maxlength="20" placeholder="Your own character" aria-label="Character name" required>
      <label class="choice"><input type="radio" name="trait" value="butterfly" checked> 🦋</label>
      <label class="choice"><input type="radio" name="trait" value="chill"> 🌿</label>
      <button class="btn primary">Be them</button>
    </form>
    <div class="tabs">${tab('all', 'Everyone')}${tab('butterfly', '🦋 Social butterflies')}${tab('chill', '🌿 Chill')}</div>
    <div class="char-grid">${cards}</div></div>`;
}

const ACTION_HINT = {
  dance: 'Hit the dance floor. +1 💃 per dancer, up to 3.',
  chat: 'Find the couch. 2 💬 each if someone else chats too.',
  drink: 'Go to the bar. 2 🍺 each if there are enough for all.',
  food: 'Raid the kitchen. 2 🍕 each if there are enough for all.',
  door: 'Bring a new friend. They bring 2 🍺 and 1 🍕. You take 1 💬.',
};

function actPanel(v, t, ui) {
  const p = me(v);
  const bid = Math.min(ui.bid ?? 0, t.maxBid);
  const cards = ['dance', 'chat', 'drink', 'food', 'door', 'star'].map((a, i) => {
    const hint = a === 'star' ? `${TRAIT_ICON[p.trait]} ${TRAIT_MOVE[p.trait]}, after everyone else has moved.` : ACTION_HINT[a];
    const sendBid = bid;
    return `<button class="acard acard-${a} pickable" style="--i:${i}" ${input({ type: 'act', action: a, bid: sendBid })}>
      <span class="acard-emoji">${ICON[a]}</span><span class="acard-title">${ACTION_NAME[a]}</span><span class="acard-hint">${esc(hint)}</span>
      ${sendBid ? `<span class="acard-label">🤜 ${sendBid}</span>` : ''}</button>`;
  }).join('');
  const bids = Array.from({ length: MAX_BID + 1 }, (_, n) => `<button class="bid ${n === bid ? 'on' : ''}" data-bid="${n}" ${n > t.maxBid ? 'disabled' : ''}>${n}</button>`).join('');
  return `<div class="panel pick-panel"><h2>Where are you going?</h2>
    <div class="fist"><span>🤜 Tokens in your fist</span>${bids}<small class="muted">Highest fist goes first: for each token, treat a friend and send them to any room you like.</small></div>
    <div class="acards actions6">${cards}</div></div>`;
}

function pullPanel(v, t) {
  const rows = t.friends.map((id) => {
    const f = friendById(v, id);
    return `<div class="pull-row">
      <button class="coaster-face" data-show-char="${esc(f.cardId ?? '')}">${charFace(v, id, 40)}</button>
      <div class="pull-who"><b>${esc(f.name)}</b> <small>${TRAIT_ICON[f.trait]} · ${total(f.tokens)} tokens</small></div>
      <div class="pull-rooms">${t.rooms.map((r) => `<button class="btn small room-btn" title="${esc(ROOM_NAME[r])}" ${input({ type: 'pull', friend: id, room: r })}>${ICON[r]}</button>`).join('')}</div>
    </div>`;
  }).join('');
  return `<div class="panel pull-panel"><h2>🤝 Treat a friend</h2>
    <p class="muted">Pick a friend and the room you send them to. They get 1 of your tokens as a treat.</p>${rows}</div>`;
}

function tiePanel(v, t) {
  return `<div class="panel"><h2>It's a tie! Where do you go?</h2>
    <div class="options">${t.rooms.map((r) => `<button class="btn" ${input({ type: 'tie', room: r })}>${ICON[r]} ${ROOM_NAME[r]}</button>`).join('')}</div></div>`;
}

function offerPanel(v, t) {
  const rows = t.targets.map((id) => `<div class="offer-row">${charFace(v, id, 36)}<span>${esc(charName(v, id))}</span>
    ${t.kinds.map((k) => `<button class="btn small" ${input({ type: 'offer', target: id, kind: k })}>Give ${ICON[k]}</button>`).join('')}</div>`).join('');
  return `<div class="panel"><h2>🥂 Buy a round?</h2>
    <p class="muted">Give one of your own 🍺 or 🍕 to someone at the bar. Players can refuse; 🦋 friends always accept and 🌿 friends always refuse.</p>
    ${rows}<button class="btn ghost wide" ${input({ type: 'offer', target: null })}>No thanks</button></div>`;
}

function respondPanel(v, list) {
  const p = me(v);
  return list.map((t) => {
    const risky = t.kind === 'drink' && p.tokens.drink + 1 - p.tokens.food > SICK_LIMIT;
    return `<div class="panel"><h2>${esc(charName(v, t.from))} offers you ${ICON[t.kind]}</h2>
      ${risky ? '<p class="warn">Careful: one more 🍺 means rolling to see if you get sick.</p>' : ''}
      <button class="btn primary" ${input({ type: 'respond', from: t.from, accept: true })}>Cheers!</button>
      <button class="btn ghost" ${input({ type: 'respond', from: t.from, accept: false })}>No thanks</button></div>`;
  }).join('');
}

function summaryTable(v) {
  const row = (c) => {
    const d = v.td?.delta?.[c.id] ?? 0;
    return `<tr class="${playerById(v, c.id) ? '' : 'friend-row'}"><td>${charFace(v, c.id, 24)} ${esc(c.name)}</td><td class="num">${d >= 0 ? '+' : ''}${d}</td><td class="num"><b>${total(c.tokens)}</b></td></tr>`;
  };
  return `<table class="summary"><thead><tr><th>Who</th><th>This hour</th><th>Total</th></tr></thead><tbody>${everyone(v).map(row).join('')}</tbody></table>`;
}

function summaryPanel(v) {
  const next = v.turn >= TURNS ? 'See who had the best night' : `On to ${TIMES[v.turn]}`;
  return `<div class="panel"><h2>${TIMES[v.turn - 1]}: how it went</h2>${summaryTable(v)}
    <button class="btn primary wide" ${input({ type: 'next' })}>${next}</button></div>`;
}

function overPanel(v) {
  const p = me(v);
  const iWon = p && v.winners.includes(p.id);
  const list = everyone(v).sort((a, b) => total(b.tokens) - total(a.tokens))
    .map((x) => `<li class="${v.winners.includes(x.id) ? 'won' : ''}">${charFace(v, x.id, 28)} ${esc(x.name)} <small>${esc(x.playerName ?? 'friend')}</small>: <b>${total(x.tokens)}</b> ${v.winners.includes(x.id) ? '🏆' : ''}</li>`).join('');
  const early = v.endedEarly;
  const title = iWon ? '🎉 Best night ever!' : early ? '🌙 Party over' : '🌅 The sun is up';
  const intro = early
    ? `The party ended early at ${TIMES[early.turn - 1]}. Everyone who already had ${WIN} or more tokens wins.`
    : `It's 6 AM. Everyone with ${WIN} or more tokens wins.`;
  return `<div class="panel over ${iWon ? 'confetti' : ''}"><h2>${title}</h2>
    <p>${intro}</p>
    <ul class="final">${list}</ul>
    <button class="btn primary wide" data-nav="home">Back to the start</button></div>`;
}

function waiting(v) {
  const names = v.waitingFor.map((s) => esc(v.seats.find((x) => x.id === s)?.name ?? '?'));
  return `<div class="panel waiting"><div class="spinner"></div><p>Waiting for ${names.join(', ') || 'the party'}…</p></div>`;
}

function controls(v, ui) {
  if (v.phase === 'over') return overPanel(v);
  const t = v.todo ?? [];
  if (!t.length) return v.phase === 'summary' ? `<div class="panel"><h2>${TIMES[v.turn - 1]}: how it went</h2>${summaryTable(v)}</div>${waiting(v)}` : waiting(v);
  switch (t[0].type) {
    case 'character': return characterPanel(v, t[0], ui);
    case 'act': return actPanel(v, t[0], ui);
    case 'pull': return pullPanel(v, t[0]);
    case 'tie': return tiePanel(v, t[0]);
    case 'offer': return offerPanel(v, t[0]);
    case 'respond': return respondPanel(v, t);
    case 'next': return summaryPanel(v);
    default: return '';
  }
}

const PHASE = { setup: 'Arriving', pick: 'Pick where to go', pull: 'Treating friends', tie: 'Moving', offer: 'Rounds at the bar', respond: 'Rounds at the bar', summary: 'Scores', over: 'Party over' };

/** Asked before the host (or a solo player) ends the party early. */
export function endConfirm() {
  return `<div class="panel end-confirm"><h3>End the party now?</h3>
    <p>Everyone sees the final scores. Anyone who already has ${WIN} or more tokens wins. This can't be undone.</p>
    <div class="row"><button class="btn primary" data-end="yes">End the party</button><button class="btn ghost" data-end="no">Keep partying</button></div></div>`;
}

/** The whole game screen. `ui` holds local-only state (bid, filter, effects). */
export function houseScreen(v, ui = {}) {
  if (v.phase === 'setup') {
    const end = ui.canEnd ? `<header class="top"><div class="time"><b>8 PM</b><small>Arriving</small></div><button class="btn small ghost end-btn" data-end="ask" title="End the party early">End</button></header>${ui.confirmEnd ? endConfirm() : ''}` : '';
    return `<main class="game house-game">${end}<section class="controls">${v.me ? controls(v, ui) : waiting(v)}</section></main>`;
  }
  const p = me(v);
  const time = v.phase === 'over' ? (v.endedEarly ? TIMES[v.endedEarly.turn - 1] : '6 AM') : TIMES[v.turn - 1];
  const e = v.eventId && eventById(v.eventId);
  const fx = ui.effects ?? {};
  const header = `<header class="top">
    <div class="time"><b>${time}</b><small>${v.phase === 'over' ? (v.endedEarly ? 'Ended early' : 'Sunrise') : `Hour ${v.turn} of ${TURNS} · ${PHASE[v.phase]}`}</small></div>
    ${p ? `<span class="me-pill" style="--c:${p.color}">${charFace(v, p.id, 26)} ${esc(p.name)} · <b>${total(p.tokens)}</b></span>` : ''}
    ${ui.canEnd && v.phase !== 'over' ? '<button class="btn small ghost end-btn" data-end="ask" title="End the party early">End</button>' : ''}
  </header>${ui.canEnd && ui.confirmEnd && v.phase !== 'over' ? endConfirm() : ''}`;
  const clock = `<ol class="clock">${TIMES.map((t, i) => `<li class="${i + 1 < Math.min(v.turn, TURNS + 1) ? 'past' : i + 1 === v.turn ? 'now' : ''}">${t}</li>`).join('')}</ol>`;
  const event = e && v.phase !== 'over' ? `<section class="event"><div class="event-emoji">${e.emoji}</div><div><h4>${esc(e.name)}</h4><p>${esc(e.text)}</p></div></section>` : '';
  const sick = fx.sick ? '<div class="sick-fx" aria-hidden="true">🤢</div>' : '';
  const door = fx.door ? '<div class="gift-fx" aria-hidden="true"><span>🚪</span><span>✨</span></div>' : '';
  const log = `<details class="log"><summary>What happened</summary><ul>${v.log.slice(-16).reverse().map((l) => `<li>${esc(l.text)}</li>`).join('')}</ul></details>`;
  return `${sick}${door}<main class="game house-game ${v.me === null ? 'board' : ''} ${fx.reveal ? 'revealing' : ''}">
    ${header}${clock}${event}
    <section class="controls">${controls(v, ui)}</section>
    ${house(v)}
    ${coasters(v)}
    ${log}
  </main>`;
}

export function houseCardModal(cardId, custom = '') {
  let c = cardId ? characterById(cardId) : null;
  if (!c && custom) {
    const [name, trait] = custom.split('|');
    c = { id: `custom:${name}`, name, trait, caption: 'Made up on the spot' };
  }
  if (!c) return '';
  return `<div class="modal" data-close-modal><div class="modal-inner">${characterCard(c)}<button class="btn wide" data-close-modal>Close</button></div></div>`;
}
