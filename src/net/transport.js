// How devices talk to each other.
//
// peer:  PeerJS over WebRTC. The free PeerJS cloud server only introduces the
//        devices; game messages then go straight from phone to host.
// local: BroadcastChannel between tabs of the same browser. Used by the tests,
//        and handy for trying a party alone (?transport=local).
//
// Both give the same shape:
//   hostListen(code, { onOpen(connId), onData(connId, msg), onClose(connId) })
//     -> Promise<{ send(connId, msg), close() }>
//   clientConnect(code, { onData(msg), onClose() })
//     -> Promise<{ send(msg), close() }>

import { peerIdFor } from './room.js';
import { loadScript } from './load-script.js';
import { iceServers } from './ice.js';

export function pickTransport(search = globalThis.location?.search ?? '') {
  return new URLSearchParams(search).get('transport') === 'local' ? localTransport : peerTransport;
}

// ---------------------------------------------------------------- local

const uid = () => Math.random().toString(36).slice(2, 10);

export const localTransport = {
  name: 'local',
  async hostListen(code, h) {
    const ch = new BroadcastChannel(`baf-${code}`);
    ch.onmessage = ({ data }) => {
      if (data.to !== 'host') return;
      if (data.kind === 'open') h.onOpen?.(data.from);
      else if (data.kind === 'data') h.onData?.(data.from, data.msg);
      else if (data.kind === 'close') h.onClose?.(data.from);
    };
    return {
      send: (connId, msg) => ch.postMessage({ to: connId, from: 'host', kind: 'data', msg }),
      close: () => {
        ch.postMessage({ to: '*', from: 'host', kind: 'close' });
        ch.close();
      },
    };
  },
  async clientConnect(code, h) {
    const me = uid();
    const ch = new BroadcastChannel(`baf-${code}`);
    ch.onmessage = ({ data }) => {
      if (data.to !== me && data.to !== '*') return;
      if (data.kind === 'data') h.onData?.(data.msg);
      else if (data.kind === 'close') h.onClose?.();
    };
    ch.postMessage({ to: 'host', from: me, kind: 'open' });
    return {
      send: (msg) => ch.postMessage({ to: 'host', from: me, kind: 'data', msg }),
      close: () => {
        ch.postMessage({ to: 'host', from: me, kind: 'close' });
        ch.close();
      },
    };
  },
};

// ---------------------------------------------------------------- PeerJS

async function loadPeer() {
  const lib = await loadScript('../../vendor/peerjs-1.5.4.min.js', 'peerjs');
  return lib.Peer;
}

/** ?peer=localhost:9000 uses your own PeerJS server instead of the free cloud one (used by tests). */
export async function peerOptions(search = globalThis.location?.search ?? '', ice = iceServers) {
  const custom = new URLSearchParams(search).get('peer');
  const { servers } = await ice();
  const config = { config: { iceServers: servers } };
  if (!custom) return config;
  const [host, port] = custom.split(':');
  return { ...config, host, port: Number(port) || 9000, path: '/', secure: false };
}

// Shown when a phone can't get through, with what to try.
export const HINTS = {
  network: 'Check your internet connection and try again.',
  timeout: 'The host may have closed the party, or your network blocks the connection. Try switching between Wi-Fi and mobile data.',
  missing: 'Check the code with the host. Their party screen must stay open.',
};

export class TransportError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export const peerTransport = {
  name: 'peer',
  async hostListen(code, h) {
    const Peer = await loadPeer();
    const peer = new Peer(peerIdFor(code), await peerOptions());
    await new Promise((resolve, reject) => {
      peer.on('open', resolve);
      peer.on('error', (e) => {
        if (e.type === 'unavailable-id') reject(new TransportError('taken', 'That room code is already in use.'));
        else reject(new TransportError('network', `Could not open the room (${e.type ?? e.message}).`));
      });
    });
    const conns = new Map();
    peer.on('connection', (conn) => {
      const id = conn.connectionId;
      conn.on('open', () => {
        conns.set(id, conn);
        h.onOpen?.(id);
      });
      conn.on('data', (msg) => h.onData?.(id, msg));
      const closed = () => {
        if (!conns.delete(id)) return;
        h.onClose?.(id);
      };
      conn.on('close', closed);
      conn.on('error', closed);
    });
    peer.on('disconnected', () => {
      // Lost the introduction server; existing games keep working. Try to come back for new joiners.
      setTimeout(() => !peer.destroyed && peer.reconnect(), 2000);
    });
    peer.on('error', (e) => console.warn('peer error', e.type));
    return {
      send: (id, msg) => {
        const c = conns.get(id);
        if (c?.open) c.send(msg);
      },
      drop: (id) => conns.get(id)?.close(),
      close: () => peer.destroy(),
    };
  },
  async clientConnect(code, h) {
    const Peer = await loadPeer();
    const peer = new Peer(await peerOptions());
    await new Promise((resolve, reject) => {
      peer.on('open', resolve);
      peer.on('error', (e) => reject(new TransportError('network', `Could not reach the party service (${e.type ?? e.message}). ${HINTS.network}`)));
    });
    const conn = peer.connect(peerIdFor(code), { reliable: true });
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new TransportError('timeout', `The host did not answer. ${HINTS.timeout}`)), 15000);
      conn.on('open', () => {
        clearTimeout(t);
        resolve();
      });
      peer.on('error', (e) => {
        clearTimeout(t);
        if (e.type === 'peer-unavailable') reject(new TransportError('missing', `No party is open with that code. ${HINTS.missing}`));
        else reject(new TransportError('network', `Connection problem (${e.type ?? e.message}).`));
      });
    });
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      h.onClose?.();
    };
    conn.on('data', (msg) => h.onData?.(msg));
    conn.on('close', close);
    conn.on('error', close);
    return {
      send: (msg) => conn.open && conn.send(msg),
      close: () => {
        closed = true;
        peer.destroy();
      },
    };
  },
};
