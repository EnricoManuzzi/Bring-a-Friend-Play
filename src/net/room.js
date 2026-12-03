// The host's side of an online party. No networking in here: the room gets
// messages from clients and hands messages back through `send`, so it can be
// tested without a network. The host's own device is the client 'host'.
//
// Client -> host:
//   { t: 'hello', clientId, name, role: 'player' | 'board' }
//   { t: 'input', input }                       a game input, for that client's seat
//   { t: 'rename', name }                       in the lobby
// Host -> client:
//   { t: 'lobby', lobby }                       who is in the room
//   { t: 'view', view, lobby }                  that client's view of the game
//   { t: 'error', message }

import { createGame, applyInput, viewFor, todo, autoMove, endEarly } from '../engine/game.js';

export { autoMove };

export const MAX_PLAYERS = 5;
export const HOST = 'host';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function makeCode(random = Math.random, length = 5) {
  let code = '';
  for (let i = 0; i < length; i++) code += CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)];
  return code;
}

export const peerIdFor = (code) => `bring-a-friend-${code.toLowerCase()}`;

const cleanName = (name) => String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 20);

export class HostRoom {
  /**
   * @param {object} o
   * @param {string} o.code
   * @param {(clientId: string, msg: object) => void} o.send
   * @param {() => void} [o.onChange]  called after anything changes (to re-render and save)
   */
  constructor({ code, send, onChange = () => {}, seed = Date.now() }) {
    this.code = code;
    this.send = send;
    this.onChange = onChange;
    this.seed = seed;
    this.players = []; // { seat, clientId, name, connected, auto }
    this.boards = new Set();
    this.mariaSeat = null;
    this.mariaChosen = false;
    this.game = null;
  }

  // ------------------------------------------------------------ saving

  toJSON() {
    return { code: this.code, seed: this.seed, players: this.players, mariaSeat: this.mariaSeat, mariaChosen: this.mariaChosen, game: this.game };
  }

  static fromJSON(data, { send, onChange }) {
    const r = new HostRoom({ code: data.code, send, onChange, seed: data.seed });
    r.players = data.players.map((p) => ({ ...p, connected: p.clientId === HOST }));
    r.mariaSeat = data.mariaSeat;
    r.mariaChosen = data.mariaChosen;
    r.game = data.game;
    return r;
  }

  // ------------------------------------------------------------ lobby

  get started() {
    return !!this.game;
  }

  lobby() {
    return {
      code: this.code,
      started: this.started,
      mariaSeat: this.mariaSeat,
      players: this.players.map(({ seat, name, connected, auto, clientId }) => ({ seat, name, connected, auto, host: clientId === HOST })),
    };
  }

  playerByClient(clientId) {
    return this.players.find((p) => p.clientId === clientId) ?? null;
  }

  /** The host plays on this device too. */
  joinHost(name) {
    return this.hello(HOST, { clientId: HOST, name, role: 'player' });
  }

  leaveHost() {
    if (this.started) return;
    this.players = this.players.filter((p) => p.clientId !== HOST);
    this.renumber();
    this.changed();
  }

  renumber() {
    const old = new Map(this.players.map((p) => [p.seat, p]));
    this.players.forEach((p, i) => (p.seat = `p${i + 1}`));
    if (this.mariaSeat) {
      const holder = old.get(this.mariaSeat);
      this.mariaSeat = holder && this.players.includes(holder) ? holder.seat : null;
    }
    this.pickDefaultMaria();
  }

  /** Default Maria holder: a player called Maria, otherwise the first player. */
  pickDefaultMaria() {
    if (this.mariaChosen && this.players.some((p) => p.seat === this.mariaSeat)) return;
    const maria = this.players.find((p) => /^maria\b/i.test(p.name));
    this.mariaSeat = (maria ?? this.players[0])?.seat ?? null;
  }

  setMaria(seat) {
    if (this.started) return;
    this.mariaSeat = seat && this.players.some((p) => p.seat === seat) ? seat : null;
    this.mariaChosen = true;
    this.changed();
  }

  setAuto(seat, auto) {
    const p = this.players.find((x) => x.seat === seat);
    if (!p) return;
    p.auto = !!auto;
    this.autopilot();
    this.changed();
  }

  /** The host calls it a night: the game ends now and every device shows the final scores. */
  endEarly() {
    if (!this.started || this.game.phase === 'over') return false;
    endEarly(this.game);
    this.changed();
    return true;
  }

  start() {
    if (this.started || !this.players.length) return false;
    this.game = createGame({
      seats: this.players.map((p) => ({ id: p.seat, name: p.name })),
      seed: this.seed,
      mariaSeat: this.mariaSeat,
    });
    this.autopilot();
    this.changed();
    return true;
  }

  // ------------------------------------------------------------ messages

  connect(clientId) {
    const p = this.playerByClient(clientId);
    if (p) {
      p.connected = true;
      this.changed();
    }
  }

  disconnect(clientId) {
    this.boards.delete(clientId);
    const p = this.playerByClient(clientId);
    if (!p) return;
    if (!this.started) {
      this.players = this.players.filter((x) => x !== p);
      this.renumber();
    } else p.connected = false;
    this.changed();
  }

  receive(clientId, msg) {
    try {
      if (msg?.t === 'hello') return this.hello(clientId, msg);
      if (msg?.t === 'rename') return this.rename(clientId, msg.name);
      if (msg?.t === 'input') return this.input(clientId, msg.input);
      throw new Error('Unknown message.');
    } catch (e) {
      this.send(clientId, { t: 'error', message: e.message });
      return false;
    }
  }

  hello(clientId, { name, role = 'player' }) {
    if (role === 'board') {
      this.boards.add(clientId);
      this.changed();
      return true;
    }
    const existing = this.playerByClient(clientId);
    if (existing) {
      existing.connected = true;
      if (!this.started && cleanName(name)) existing.name = cleanName(name);
      this.changed();
      return true;
    }
    if (this.started) {
      // Lost your phone's memory? Rejoin an empty seat with the same name.
      const away = this.players.find((p) => !p.connected && p.clientId !== HOST && p.name.toLowerCase() === cleanName(name).toLowerCase());
      if (!away) throw new Error('This party has already started.');
      away.clientId = clientId;
      away.connected = true;
      this.changed();
      return true;
    }
    if (this.players.length >= MAX_PLAYERS) throw new Error('This party is full (5 players).');
    const n = cleanName(name) || `Player ${this.players.length + 1}`;
    // the host is always the first seat
    const p = { seat: '', clientId, name: n, connected: true, auto: false };
    if (clientId === HOST) this.players.unshift(p);
    else this.players.push(p);
    this.renumber();
    this.changed();
    return true;
  }

  rename(clientId, name) {
    const p = this.playerByClient(clientId);
    if (!p || this.started || !cleanName(name)) return false;
    p.name = cleanName(name);
    this.pickDefaultMaria();
    this.changed();
    return true;
  }

  input(clientId, input) {
    const p = this.playerByClient(clientId);
    if (!p || !this.started) throw new Error('You are not playing in this party.');
    applyInput(this.game, p.seat, input);
    this.autopilot();
    this.changed();
    return true;
  }

  /**
   * Seats on autopilot (someone who left) make the simplest move, so the party
   * can go on: no bids, refuse offers, Chat, first option, keep going.
   */
  autopilot() {
    if (!this.game) return;
    for (let guard = 0; guard < 200; guard++) {
      const p = this.players.find((x) => x.auto && todo(this.game, x.seat).length);
      if (!p) return;
      applyInput(this.game, p.seat, autoMove(this.game, todo(this.game, p.seat)[0]));
    }
  }

  // ------------------------------------------------------------ sending

  changed() {
    this.broadcast();
    this.onChange();
  }

  messageFor(clientId) {
    const lobby = this.lobby();
    if (!this.game) return { t: 'lobby', lobby };
    const p = this.playerByClient(clientId);
    return { t: 'view', lobby, view: viewFor(this.game, p ? p.seat : null) };
  }

  broadcast() {
    for (const p of this.players) if (p.connected && p.clientId !== HOST) this.send(p.clientId, this.messageFor(p.clientId));
    for (const b of this.boards) this.send(b, this.messageFor(b));
  }
}
