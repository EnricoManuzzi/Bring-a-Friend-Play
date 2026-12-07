// The screens around the game: home, solo setup, how to play.

import { esc, face } from '../house/render.js';
import { CHARACTERS } from '../house/characters.js';

export function homeScreen({ canResume, online = false, joinCode = '' }) {
  return `<main class="home">
    <div class="hero">
      <div class="disco" aria-hidden="true">🪩</div>
      <h1>Bring a Friend</h1>
      <p class="byline">A Marico Production</p>
      <p class="pitch">You're at an open party. Hit the dance floor, raid the kitchen, buy a round and bring your friends. Have the best night of your life before the sun comes up.</p>
    </div>
    <div class="menu">
      ${canResume ? '<button class="btn primary wide" data-nav="resume">Continue your party</button>' : ''}
      <button class="btn ${canResume ? '' : 'primary'} wide" data-nav="solo">Play solo</button>
      ${online ? `<button class="btn wide" data-nav="host">Host a party</button>
      <form class="join" data-form="join">
        <input name="code" placeholder="Room code" autocomplete="off" maxlength="6" value="${esc(joinCode)}" aria-label="Room code">
        <button class="btn">Join</button>
      </form>` : ''}
      <button class="link" data-nav="howto">How to play</button>
    </div>
  </main>`;
}

export function soloScreen() {
  const crowd = CHARACTERS.slice(0, 42).filter((_, i) => i % 6 === 0).map((c) => face(c.id, { size: 44, gold: c.gold, title: c.name })).join('');
  return `<main class="setup">
    <button class="link back" data-nav="home">← Back</button>
    <h2>Solo party</h2>
    <p>You and a house full of friends. Reach 10 tokens by 6 AM to win, and see if the friends get there too.</p>
    <form data-form="solo">
      <label>Your name <input name="name" maxlength="20" placeholder="You" autocomplete="nickname"></label>
      <button class="btn primary wide">Start the party</button>
    </form>
    <div class="preview crowd-preview">${crowd}</div>
  </main>`;
}

export function howToScreen() {
  return `<main class="howto">
    <button class="link back" data-nav="home">← Back</button>
    <h2>How to play</h2>
    <p>The party runs from 8 PM to 6 AM: 5 turns. Every character with <b>10 tokens</b> at 6 AM wins, so you can all win together.</p>
    <ol>
      <li><b>Pick who you are.</b> Choose any of the 42 characters, or make up your own. 🦋 Social butterflies love a crowd, 🌿 chill ones like a quiet corner.</li>
      <li><b>Event.</b> Each hour an event changes one thing: pizza arrives, karaoke on the couch, the neighbours complain.</li>
      <li><b>Pick where to go.</b> Everyone picks at once: 💃 dance floor, 💬 couch, 🍺 bar, 🍕 kitchen, 🚪 bring a friend, or ⭐ do your thing. Hide 0 to 2 tokens in your fist. The highest fist goes first: for each token, treat a friend and send them to any room you like.</li>
      <li><b>Friends.</b> Friends nobody pulled roll the room die. ⭐ sends 🦋 to the busiest room and 🌿 to the quietest.</li>
      <li><b>Score.</b> 💃 1 per dancer (up to 3). 💬 2 each if 2 or more chat. 🍺 and 🍕 give 2 each if there are enough for everyone.</li>
      <li><b>Rounds at the bar.</b> At the bar you can give your own 🍺 or 🍕 to someone. Too many 🍺 without 🍕 and you might get sick and lose them all.</li>
    </ol>
    <p>Tokens are points. Everyone with 10 at 6 AM wins. Every friend is a character with their own tokens, so friends can win too.</p>
    <p><a href="https://github.com/EnricoManuzzi/Bring-a-Friend/blob/main/RULES.md" target="_blank" rel="noopener">Full rules</a></p>
  </main>`;
}
