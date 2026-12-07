// The one entry point the app uses for the rules. The game itself lives in
// src/house/ (see RULES.md); this adds the lobby's "Maria card" choice.

import * as house from '../house/engine.js';

export { applyInput, todo, waitingFor, viewFor, autoMove, endEarly, RuleError } from '../house/engine.js';

/**
 * @param {object} o
 * @param {{id: string, name: string}[]} o.seats
 * @param {number} [o.seed]
 * @param {string|null} [o.mariaSeat]  this seat plays the gold Maria card
 * @param {Record<string, string|{name: string, trait: string}>} [o.characters]  pre-picked characters
 */
export function createGame({ seats, seed = Date.now(), mariaSeat = null, characters = {} }) {
  return house.createGame({ seats, seed, characters: { ...(mariaSeat ? { [mariaSeat]: 'maria' } : {}), ...characters } });
}
