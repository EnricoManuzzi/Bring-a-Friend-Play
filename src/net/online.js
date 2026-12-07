// Glue between the app and online play: hosting, joining, the lobby screens.

import { HostSession, RemoteSession } from './sessions.js';
import { makeCode, MAX_PLAYERS } from './room.js';
import { pickTransport } from './transport.js';
import { esc, characterCard } from '../house/render.js';
import { characterById } from '../house/characters.js';

import { loadScript } from './load-script.js';

const qrCache = new Map();

export function joinLink(code, loc = globalThis.location) {
  // keep test-only settings (transport, peer server) in the link
  const keep = new URLSearchParams();
  const params = new URLSearchParams(loc.search);
  for (const k of ['transport', 'peer']) if (params.get(k)) keep.set(k, params.get(k));
  const q = keep.toString();
  return `${loc.origin}${loc.pathname}${q ? `?${q}` : ''}#join=${code}`;
}

export function boardLink(code, loc = globalThis.location) {
  return joinLink(code, loc).replace('#join=', '#board=');
}

// ---------------------------------------------------------------- screens

function playerList(lobby, { host = false, me = null } = {}) {
  const rows = lobby.players.map((p) => {
    const maria = lobby.mariaSeat === p.seat;
    const controls = host
      ? `<span class="row-actions">
          ${lobby.started ? '' : `<button class="btn small ${maria ? 'gold' : 'ghost'}" data-online="maria:${p.seat}" title="Give the Maria card">💖</button>`}
          ${lobby.started && !p.host ? `<button class="btn small ghost" data-online="auto:${p.seat}:${p.auto ? 0 : 1}">${p.auto ? 'Let them play' : 'Play for them'}</button>` : ''}
        </span>`
      : maria ? '<span class="row-actions">💖</span>' : '';
    return `<li class="player ${p.connected ? '' : 'away'}"><span class="online-dot"></span>
      <span class="pname">${esc(p.name)}${p.host ? ' <small>host</small>' : ''}${me === p.seat ? ' <small>you</small>' : ''}${p.auto ? ' <small>on autopilot</small>' : ''}${p.connected ? '' : ' <small>away</small>'}</span>${controls}</li>`;
  }).join('');
  return `<ul class="players">${rows || '<li class="muted">Nobody yet. Share the code!</li>'}</ul>`;
}

export function hostLobbyScreen(session) {
  const lobby = session.lobby;
  const link = joinLink(lobby.code);
  const hostPlaying = lobby.players.some((p) => p.host);
  const n = lobby.players.length;
  return `<main class="lobby">
    <button class="link back" data-online="leave">← Close the room</button>
    <h2>Your party is open</h2>
    <p>Friends scan the code or open the link on their phones.</p>
    <div class="room">
      <div class="qr" data-qr="${esc(link)}"></div>
      <div><p class="muted small">Room code</p><p class="code">${esc(lobby.code)}</p>
      <button class="btn small" data-copy="${esc(link)}">Copy link</button></div>
    </div>
    ${session.status ? `<p class="muted">${esc(session.status)}</p>` : ''}
    <h3>Players ${n}/${MAX_PLAYERS}</h3>
    ${playerList(lobby, { host: true, me: session.mySeat })}
    <p class="muted small">💖 marks who plays the gold Maria card. Tap 💖 to change it, or tap it again so everyone picks their own character.</p>
    ${hostPlaying
      ? '<button class="btn ghost wide" data-online="host-leave">Don\'t play on this device (use it as the shared board)</button>'
      : `<form class="inline" data-form="host-join"><input name="name" maxlength="20" placeholder="Your name" aria-label="Your name"><button class="btn">I'm playing too</button></form>`}
    <button class="btn primary wide" data-online="start" ${n ? '' : 'disabled'}>Start the party${n ? ` with ${n} player${n === 1 ? '' : 's'}` : ''}</button>
    <p class="muted small">Keep this screen open until the party ends. It runs the game for everyone. Want the board on a TV or laptop too? Open <button class="link" data-copy="${esc(boardLink(lobby.code))}">the board link</button> there.</p>
  </main>`;
}

export function joinNameScreen(code, error = '') {
  return `<main class="lobby">
    <button class="link back" data-nav="home">← Back</button>
    <h2>Join party ${esc(code)}</h2>
    ${error ? `<p class="toast">${esc(error)}</p>` : ''}
    <form class="setup-form" data-form="join-name">
      <input type="hidden" name="code" value="${esc(code)}">
      <label>Your name <input name="name" maxlength="20" placeholder="Your name" autocomplete="nickname" required></label>
      <button class="btn primary wide">Join</button>
    </form>
  </main>`;
}

export function clientLobbyScreen(session) {
  if (session.fatal) {
    return `<main class="lobby"><h2>Can't join</h2><p>${esc(session.fatal)}</p><button class="btn wide" data-nav="home">Back to the start</button></main>`;
  }
  const lobby = session.lobby;
  if (!lobby) return `<main class="lobby"><div class="panel waiting"><div class="spinner"></div><p>${esc(session.status ?? 'Joining…')}</p></div></main>`;
  return `<main class="lobby">
    <h2>You're in! 🎉</h2>
    <p>Party <b>${esc(lobby.code)}</b>. The host starts the party when everyone is here.</p>
    ${session.status ? `<p class="status">${esc(session.status)}</p>` : ''}
    ${playerList(lobby)}
    <div class="panel waiting"><div class="spinner"></div><p>Waiting for the host to start…</p></div>
    <div class="preview">${characterCard(characterById('maria'), { compact: true })}</div>
  </main>`;
}

/** A thin bar on the host's game screen to help players who dropped out. */
export function hostBar(session) {
  const away = session.lobby.players.filter((p) => !p.connected || p.auto);
  if (!away.length) return '';
  return `<section class="hostbar"><h4>Host</h4>${playerList({ ...session.lobby, players: away }, { host: true })}
    <p class="muted small">Players who drop out can rejoin with the same link. Meanwhile you can play for them automatically.</p></section>`;
}

// ---------------------------------------------------------------- wiring

function attachHostScreens(session) {
  session.screen = () => (session.room.started ? null : hostLobbyScreen(session));
  session.banner = () => (session.room.started ? hostBar(session) : '');
  return session;
}

function attachClientScreens(session) {
  session.screen = () => (session.view ? null : clientLobbyScreen(session));
  return session;
}

export const online = {
  async host(app, { transport = pickTransport() } = {}) {
    const saved = HostSession.saved();
    const code = saved?.code ?? makeCode();
    const session = attachHostScreens(new HostSession({ code, transport, saved }));
    app.useSession(session);
    try {
      await session.open();
    } catch (e) {
      if (e.code === 'taken' && saved) {
        // The old room id may still be held for a few seconds after a reload.
        session.status = 'Reopening your room…';
        session.emit();
        setTimeout(() => online.host(app, { transport }), 3000);
        return;
      }
      session.status = e.message;
      session.emit();
    }
  },

  join(app, code, { transport = pickTransport(), name } = {}) {
    code = String(code).toUpperCase();
    const board = new URLSearchParams(location.hash.slice(1)).get('board');
    if (board) return online.board(app, board, { transport });
    const remembered = (() => {
      try {
        return localStorage.getItem('baf-name') ?? '';
      } catch {
        return '';
      }
    })();
    const rejoining = (() => {
      try {
        return !!(localStorage.getItem(`baf-client-${code}`) || sessionStorage.getItem(`baf-client-${code}`));
      } catch {
        return false;
      }
    })();
    if (!name && !(rejoining && remembered)) {
      app.extra = joinNameScreen(code);
      app.screen = 'join';
      app.render();
      return;
    }
    const session = attachClientScreens(new RemoteSession({ code, transport, name: name ?? remembered }));
    app.useSession(session);
    session.connect();
  },

  board(app, code, { transport = pickTransport() } = {}) {
    const session = attachClientScreens(new RemoteSession({ code: code.toUpperCase(), transport, role: 'board' }));
    app.useSession(session);
    session.connect();
  },

  onSubmit(app, form, data) {
    if (form === 'join-name') {
      const name = String(data.name ?? '').trim();
      try {
        localStorage.setItem('baf-name', name);
      } catch {
        /* ignore */
      }
      online.join(app, data.code, { name });
    } else if (form === 'host-join' && app.session?.isHost) {
      app.session.room.joinHost(String(data.name ?? '').trim() || 'Host');
    }
  },

  onAction(app, action) {
    const s = app.session;
    if (action === 'leave') {
      s?.close({ forget: true });
      app.session = null;
      app.go('home');
      return;
    }
    if (!s?.isHost) return;
    const [verb, seat, flag] = action.split(':');
    if (verb === 'start') s.room.start();
    else if (verb === 'maria') s.room.setMaria(s.room.mariaSeat === seat ? null : seat);
    else if (verb === 'auto') s.room.setAuto(seat, flag === '1');
    else if (verb === 'host-leave') s.room.leaveHost();
  },

  /** Fill in QR codes after a render. */
  async afterRender(root) {
    for (const el of root.querySelectorAll('[data-qr]')) {
      const text = el.dataset.qr;
      if (!qrCache.has(text)) {
        try {
          const qrcode = await loadScript('../../vendor/qrcode-generator-1.4.4.js', 'qrcode');
          const qr = qrcode(0, 'M');
          qr.addData(text);
          qr.make();
          qrCache.set(text, qr.createSvgTag({ cellSize: 5, margin: 2, scalable: true }));
        } catch {
          qrCache.set(text, '');
        }
      }
      if (el.isConnected && !el.innerHTML) el.innerHTML = qrCache.get(text);
    }
  },
};
