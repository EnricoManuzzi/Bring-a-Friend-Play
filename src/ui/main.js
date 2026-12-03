// The app shell: picks a screen, renders it, and turns clicks into inputs.

import { houseScreen, houseCardModal } from '../house/render.js';
import { homeScreen, soloScreen, howToScreen } from './screens.js';
import { LocalSession } from './session.js';

export class App {
  constructor(root, { online = null } = {}) {
    this.root = root;
    this.online = online; // { host(app), join(app, code) } once online play is loaded
    this.screen = 'home';
    this.session = null;
    this.ui = {};
    this.extra = null; // extra screen HTML from the online module (lobby, join)
    root.addEventListener('click', (e) => this.onClick(e));
    root.addEventListener('submit', (e) => this.onSubmit(e));
  }

  start() {
    const hash = new URLSearchParams(location.hash.slice(1));
    if (this.online && hash.get('board')) return this.online.board(this, hash.get('board'));
    if (this.online && hash.get('join')) return this.online.join(this, hash.get('join'));
    this.render();
  }

  go(screen) {
    this.screen = screen;
    this.extra = null;
    this.render();
    window.scrollTo?.(0, 0);
  }

  useSession(session) {
    this.session?.close?.();
    this.session = session;
    this.extra = null;
    this.ui = {};
    this.seen = null;
    session.onChange(() => this.render());
    this.screen = 'game';
    this.render();
  }

  render() {
    let html;
    if (this.extra) html = this.extra;
    else if (this.screen === 'game' && this.session?.screen?.()) html = this.session.screen();
    else if (this.screen === 'game' && this.session?.view) {
      const v = this.session.view;
      // One-off effects: someone gets sick, a new friend walks in.
      const revealKey = v.td && Object.keys(v.td.actions ?? {}).length ? `${v.turn}` : null;
      const fresh = this.seen ? v.log.slice(this.seen.log) : [];
      const effects = {
        reveal: !!revealKey && this.seen?.reveal !== revealKey,
        sick: fresh.some((l) => l.text.startsWith('🤢')),
        door: fresh.some((l) => l.text.startsWith('🚪') && l.text.includes('brings')),
      };
      this.seen = { log: v.log.length, reveal: revealKey };
      // The host (or a solo player) can end the party early; remote players and boards can't.
      const canEnd = typeof this.session.endEarly === 'function';
      html = houseScreen(v, { ...this.ui, effects, canEnd });
      if (this.session.error) html = `<div class="toast">${this.session.error.replace(/</g, '&lt;')}</div>${html}`;
      if (this.session.banner) html = html.replace('<section class="controls">', `${this.session.banner()}<section class="controls">`);
      if (this.session.status) html = `<div class="status">${this.session.status.replace(/</g, '&lt;')}</div>${html}`;
    } else if (this.screen === 'solo') html = soloScreen();
    else if (this.screen === 'howto') html = howToScreen();
    else html = homeScreen({ canResume: !!LocalSession.resumeSolo(), online: !!this.online });
    if (this.ui.charModal) html += houseCardModal(this.ui.charModal.id, this.ui.charModal.custom);
    this.root.innerHTML = html;
    this.online?.afterRender?.(this.root);
  }

  onClick(e) {
    const el = e.target.closest('[data-input],[data-nav],[data-close-modal],[data-online],[data-copy],[data-bid],[data-char-filter],[data-show-char],[data-end]');
    if (!el) return;
    if (el.dataset.online) {
      e.preventDefault();
      this.online?.onAction(this, el.dataset.online);
      return;
    }
    if (el.dataset.copy) {
      navigator.clipboard?.writeText(el.dataset.copy).then(() => (el.textContent = 'Copied!'), () => {});
      return;
    }
    if (el.dataset.closeModal !== undefined) {
      if (el === e.target || el.tagName === 'BUTTON') {
        this.ui.charModal = null;
        this.render();
      }
      return;
    }
    if (el.dataset.end) {
      e.preventDefault();
      if (el.dataset.end === 'yes') this.session?.endEarly?.();
      this.ui.confirmEnd = el.dataset.end === 'ask';
      this.render();
      return;
    }
    if (el.dataset.bid !== undefined) {
      this.ui.bid = Number(el.dataset.bid);
      this.render();
      return;
    }
    if (el.dataset.charFilter) {
      this.ui.charFilter = el.dataset.charFilter;
      this.render();
      return;
    }
    if (el.dataset.showChar !== undefined) {
      if (el.dataset.showChar || el.dataset.custom) {
        this.ui.charModal = { id: el.dataset.showChar, custom: el.dataset.custom };
        this.render();
      }
      return;
    }
    if (el.dataset.input) {
      e.preventDefault();
      if (JSON.parse(el.dataset.input).type === 'act') this.ui.bid = 0;
      this.session?.send(JSON.parse(el.dataset.input));
      return;
    }
    const nav = el.dataset.nav;
    if (nav === 'resume') {
      const s = LocalSession.resumeSolo();
      if (s) this.useSession(s);
    } else if (nav === 'home') {
      this.session?.close?.({ forget: this.session?.view?.phase === 'over' });
      this.session = null;
      if (location.hash) history.replaceState(null, '', location.pathname);
      this.go('home');
    } else if (nav === 'host') {
      if (this.online) this.online.host(this);
    } else this.go(nav);
  }

  onSubmit(e) {
    const form = e.target.closest('[data-form]');
    if (!form) return;
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    if (form.dataset.form === 'solo') {
      LocalSession.clearSolo();
      this.useSession(LocalSession.startSolo({ name: data.name?.trim() }));
    } else if (form.dataset.form === 'house-custom') {
      const name = String(data.name ?? '').trim();
      if (name) this.session?.send({ type: 'character', custom: { name, trait: data.trait === 'chill' ? 'chill' : 'butterfly' } });
    } else if (form.dataset.form === 'join' && this.online) {
      const code = String(data.code ?? '').trim().toUpperCase();
      if (code) this.online.join(this, code);
    } else if (this.online?.onSubmit) this.online.onSubmit(this, form.dataset.form, data);
  }
}
