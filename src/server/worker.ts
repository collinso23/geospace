// The stand-in server for prototype 1: the authoritative simulation runs in this worker
// and talks to the page only through ClientMessage / ServerMessage.

import type { ClientMessage, ServerMessage } from '../shared/protocol';
import { GameHost } from './host';

const post = (m: ServerMessage): void => (self as unknown as { postMessage(m: unknown): void }).postMessage(m);
const host = new GameHost(post);

self.onmessage = (e: MessageEvent<ClientMessage>) => host.handle(e.data);

let last = performance.now();
setInterval(() => {
  const now = performance.now();
  host.advance(now - last);
  last = now;
}, 20);
