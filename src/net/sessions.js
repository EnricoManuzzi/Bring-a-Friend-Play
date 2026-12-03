// Sessions for online play, with the same shape as LocalSession
// (view, send, onChange, error, status, close), so the game screen doesn't
// care where the game runs.

import { HostRoom, HOST } from './room.js';
import { viewFor } from '../engine/game.js';

export const HOST_KEY = 'baf-host-v1';
const PING_MS = 4000;
const SILENT_MS = 15000;

function store() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

class Emitter {
  constructor() {
    this.listeners = new Set();
    this.error = null;
    this.status = null;
  }
  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  emit() {
    for (const fn of this.listeners) fn();
  }
}

// ---------------------------------------------------------------- host

export class HostSession extends Emitter {
  /**
   * @param {object} o
   * @param {string} o.code
   * @param {object} o.transport  see transport.js
   * @param {object} [o.saved]     a saved room to resume
   */
  constructor({ code, transport, saved = null, timers = globalThis }) {
    super();
    this.code = code;
    this.transport = transport;
    this.timers = timers;
    this.byClient = new Map(); // clientId -> connId
    this.byConn = new Map(); // connId -> clientId
    this.lastSeen = new Map(); // connId -> time
    const hooks = { send: (clientId, msg) => this.deliver(clientId, msg), onChange: () => this.changed() };
    this.room = saved ? HostRoom.fromJSON(saved, hooks) : new HostRoom({ code, ...hooks });
    this.isHost = true;
    this.wakeLock = null;
  }

  static saved() {
    try {
      const data = JSON.parse(store()?.getItem(HOST_KEY) ?? 'null');
      if (!data?.code || data.game?.phase === 'over') return null;
      return data;
    } catch {
      return null;
    }
  }

  static forget() {
    try {
      store()?.removeItem(HOST_KEY);
    } catch {
      /* ignore */
    }
  }

  async open() {
    this.status = 'Opening the room…';
    this.emit();
    this.link = await this.transport.hostListen(this.code, {
      onOpen: (connId) => this.lastSeen.set(connId, Date.now()),
      onData: (connId, msg) => this.fromClient(connId, msg),
      onClose: (connId) => this.lost(connId),
    });
    this.status = null;
    this.watchdog = this.timers.setInterval?.(() => this.checkSilent(), PING_MS);
    this.keepAwake();
    this.emit();
  }

  fromClient(connId, msg) {
    this.lastSeen.set(connId, Date.now());
    if (msg?.t === 'ping') return this.link.send(connId, { t: 'pong' });
    if (msg?.t === 'hello') {
      const clientId = String(msg.clientId ?? connId).slice(0, 64);
      if (clientId === HOST) return;
      const old = this.byClient.get(clientId);
      if (old && old !== connId) this.byConn.delete(old);
      this.byClient.set(clientId, connId);
      this.byConn.set(connId, clientId);
      this.room.receive(clientId, msg);
      return;
    }
    const clientId = this.byConn.get(connId);
    if (clientId) this.room.receive(clientId, msg);
  }

  lost(connId) {
    this.lastSeen.delete(connId);
    const clientId = this.byConn.get(connId);
    this.byConn.delete(connId);
    if (clientId && this.byClient.get(clientId) === connId) {
      this.byClient.delete(clientId);
      this.room.disconnect(clientId);
    }
  }

  checkSilent() {
    const now = Date.now();
    for (const [connId, t] of this.lastSeen) {
      if (now - t > SILENT_MS) {
        this.link.drop?.(connId);
        this.lost(connId);
      }
    }
  }

  deliver(clientId, msg) {
    if (clientId === HOST) {
      if (msg.t === 'error') this.error = msg.message;
      return;
    }
    const connId = this.byClient.get(clientId);
    if (connId) this.link?.send(connId, msg);
  }

  changed() {
    try {
      store()?.setItem(HOST_KEY, JSON.stringify(this.room.toJSON()));
    } catch {
      /* ignore */
    }
    this.emit();
  }

  get mySeat() {
    return this.room.playerByClient(HOST)?.seat ?? null;
  }

  get view() {
    return this.room.game ? viewFor(this.room.game, this.mySeat) : null;
  }

  get lobby() {
    return this.room.lobby();
  }

  send(input) {
    this.error = null;
    this.room.receive(HOST, { t: 'input', input });
    this.emit();
  }

  /** Call it a night: every phone gets the final scores, and the saved room is cleared. */
  endEarly() {
    if (!this.room.endEarly()) return;
    HostSession.forget();
  }

  async keepAwake() {
    const nav = globalThis.navigator;
    if (!nav?.wakeLock) return;
    const grab = async () => {
      try {
        if (document.visibilityState === 'visible') this.wakeLock = await nav.wakeLock.request('screen');
      } catch {
        /* the browser said no; the game still works */
      }
    };
    await grab();
    this.onVisible = () => grab();
    document.addEventListener('visibilitychange', this.onVisible);
  }

  close({ forget = false } = {}) {
    this.listeners.clear();
    this.timers.clearInterval?.(this.watchdog);
    this.link?.close();
    this.wakeLock?.release?.().catch?.(() => {});
    if (this.onVisible) document.removeEventListener('visibilitychange', this.onVisible);
    if (forget) HostSession.forget();
  }
}

// ---------------------------------------------------------------- player or board

export function clientIdFor(code, { perTab = false } = {}) {
  const key = `baf-client-${code}`;
  try {
    const box = perTab ? globalThis.sessionStorage : store();
    let id = box?.getItem(key);
    if (!id) {
      id = `c-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
      box?.setItem(key, id);
    }
    return id;
  } catch {
    return `c-${Math.random().toString(36).slice(2)}`;
  }
}

export class RemoteSession extends Emitter {
  constructor({ code, transport, name = '', role = 'player', timers = globalThis, clientId = null }) {
    super();
    this.code = code;
    this.transport = transport;
    this.name = name;
    this.role = role;
    this.timers = timers;
    this.clientId = clientId
      ?? (role === 'board' ? `board-${Math.random().toString(36).slice(2)}` : clientIdFor(code, { perTab: transport.name === 'local' }));
    this.view = null;
    this.lobby = null;
    this.closed = false;
    this.retries = 0;
    this.fatal = null;
  }

  async connect() {
    this.status = this.retries ? 'Connection lost. Reconnecting…' : 'Joining the party…';
    this.emit();
    try {
      this.link = await this.transport.clientConnect(this.code, {
        onData: (msg) => this.fromHost(msg),
        onClose: () => this.dropped(),
      });
    } catch (e) {
      if (e.code === 'missing' && !this.view && !this.lobby) {
        this.fatal = e.message;
        this.status = null;
        this.emit();
        return;
      }
      return this.retry();
    }
    this.retries = 0;
    this.lastPong = Date.now();
    this.link.send({ t: 'hello', clientId: this.clientId, name: this.name, role: this.role });
    this.timers.clearInterval?.(this.pinger);
    this.pinger = this.timers.setInterval?.(() => {
      this.link?.send({ t: 'ping' });
      if (Date.now() - this.lastPong > SILENT_MS) this.dropped();
    }, PING_MS);
    this.status = null;
    this.emit();
  }

  fromHost(msg) {
    this.lastPong = Date.now();
    if (msg.t === 'pong') return;
    if (msg.t === 'lobby') {
      this.lobby = msg.lobby;
      this.view = null;
    } else if (msg.t === 'view') {
      this.lobby = msg.lobby;
      this.view = msg.view;
    } else if (msg.t === 'error') {
      if (!this.view && !this.lobby) this.fatal = msg.message;
      else this.error = msg.message;
    }
    this.emit();
  }

  dropped() {
    if (this.closed) return;
    this.timers.clearInterval?.(this.pinger);
    const old = this.link;
    this.link = null;
    old?.close();
    this.retry();
  }

  retry() {
    if (this.closed) return;
    this.retries += 1;
    this.status = 'Connection lost. Reconnecting…';
    this.emit();
    const wait = Math.min(1000 * this.retries, 5000);
    this.timers.setTimeout?.(() => !this.closed && this.connect(), wait);
  }

  send(input) {
    this.error = null;
    if (!this.link) {
      this.error = 'Not connected right now. Try again in a moment.';
      this.emit();
      return;
    }
    this.link.send({ t: 'input', input });
  }

  rename(name) {
    this.name = name;
    this.link?.send({ t: 'rename', name });
  }

  close() {
    this.closed = true;
    this.listeners.clear();
    this.timers.clearInterval?.(this.pinger);
    this.link?.close();
  }
}
