// A session is what the screen talks to: it has a view for "my" seat, takes
// inputs, and tells listeners when something changed. The solo game runs
// the engine right here. Online games use the same shape (see src/net/).

import { createGame, applyInput, viewFor, endEarly } from '../engine/game.js';

export const SOLO_KEY = 'baf-solo-v2'; // bump when saved games stop fitting the engine

function storage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export class LocalSession {
  /** @param {object} state  an engine state; @param {string} seat */
  constructor(state, seat, { saveKey = SOLO_KEY } = {}) {
    this.state = state;
    this.seat = seat;
    this.saveKey = saveKey;
    this.listeners = new Set();
    this.error = null;
  }

  static startSolo({ name, seed = Date.now() }) {
    const state = createGame({ seats: [{ id: 'p1', name: name || 'You' }], seed });
    const s = new LocalSession(state, 'p1');
    s.save();
    return s;
  }

  static resumeSolo() {
    const raw = storage()?.getItem(SOLO_KEY);
    if (!raw) return null;
    try {
      const state = JSON.parse(raw);
      if (!state?.seats || state.variant !== 'house' || state.phase === 'over') return null;
      return new LocalSession(state, 'p1');
    } catch {
      return null;
    }
  }

  static clearSolo() {
    try {
      storage()?.removeItem(SOLO_KEY);
    } catch {
      /* private mode */
    }
  }

  get view() {
    return viewFor(this.state, this.seat);
  }

  /** Stop a solo party now; the scores so far stand. */
  endEarly() {
    endEarly(this.state);
    this.save();
    this.emit();
  }

  send(input) {
    this.error = null;
    try {
      applyInput(this.state, this.seat, input);
    } catch (e) {
      this.error = e.message;
    }
    this.save();
    this.emit();
  }

  save() {
    try {
      if (this.state.phase === 'over') storage()?.removeItem(this.saveKey);
      else storage()?.setItem(this.saveKey, JSON.stringify(this.state));
    } catch {
      /* storage can be unavailable; the game still works */
    }
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    for (const fn of this.listeners) fn();
  }

  close() {
    this.listeners.clear();
  }
}
