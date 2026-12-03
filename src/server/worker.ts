// The stand-in server for prototype 1: the authoritative simulation runs in this worker
// and talks to the page only through ClientMessage / ServerMessage.

import type { ClientMessage, ServerMessage } from '../shared/protocol';
import { GameHost } from './host';
import { idbSaveStore } from './saveStore';

const post = (m: ServerMessage): void => (self as unknown as { postMessage(m: unknown): void }).postMessage(m);
// Snapshot saves are kept here, on the server's side (build order step 10c, Part 6).
const host = new GameHost(post, undefined, typeof indexedDB === 'undefined' ? null : idbSaveStore());

self.onmessage = (e: MessageEvent<ClientMessage>) => host.handle(e.data);

let last = performance.now();
setInterval(() => {
  const now = performance.now();
  host.advance(now - last);
  last = now;
}, 20);
