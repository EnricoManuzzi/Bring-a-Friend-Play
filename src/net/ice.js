// Which servers help two devices find each other (WebRTC "ICE" servers).
//
// STUN is free and is enough on most home Wi-Fi. Phones on mobile data or
// strict networks sometimes need a TURN relay that passes the (tiny) game
// messages along. The relays built into PeerJS no longer answer, so the app
// lets you plug in your own: put a credentials URL from a free TURN service
// (for example Metered: https://<app>.metered.live/api/v1/turn/credentials?apiKey=...)
// in TURN_URL below, or pass ?turn=<url> in the page link to try one out.

export const TURN_URL = '';

export const STUN_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

/** The TURN credentials URL to use: ?turn= in the link wins over TURN_URL. */
export function turnUrl(search = globalThis.location?.search ?? '', fallback = TURN_URL) {
  return new URLSearchParams(search).get('turn') || fallback || '';
}

const isServer = (s) => s && (typeof s.urls === 'string' || Array.isArray(s.urls));

/**
 * The ICE servers for a Peer: always STUN, plus TURN when a credentials URL is set
 * and answers within `timeoutMs`. Never throws: without TURN, play still works on
 * most networks.
 */
export async function iceServers({ url = turnUrl(), fetchFn = globalThis.fetch, timeoutMs = 4000 } = {}) {
  if (!url || !fetchFn) return { servers: STUN_SERVERS, relay: false };
  try {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = setTimeout(() => ctrl?.abort(), timeoutMs);
    const res = await fetchFn(url, ctrl ? { signal: ctrl.signal } : undefined);
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const list = (Array.isArray(data) ? data : data?.iceServers ?? []).filter(isServer);
    const turn = list.filter((s) => [].concat(s.urls).some((u) => /^turns?:/.test(u)));
    if (!turn.length) return { servers: STUN_SERVERS, relay: false };
    return { servers: [...STUN_SERVERS, ...turn], relay: true };
  } catch (e) {
    console.warn('No TURN relay:', e.message);
    return { servers: STUN_SERVERS, relay: false };
  }
}
