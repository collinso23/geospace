import type { ClientMessage, ServerMessage } from '../shared/protocol';

/** How a client reaches the authoritative world. Prototype 1: a Web Worker. Later: a WebSocket. */
export interface Transport {
  send(m: ClientMessage): void;
  onMessage(cb: (m: ServerMessage) => void): void;
}

export class WorkerTransport implements Transport {
  private readonly worker = new Worker(new URL('../server/worker.ts', import.meta.url), { type: 'module' });
  private readonly listeners: ((m: ServerMessage) => void)[] = [];

  constructor() {
    this.worker.onmessage = (e: MessageEvent<ServerMessage>) => {
      for (const l of this.listeners) l(e.data);
    };
  }

  send(m: ClientMessage): void {
    this.worker.postMessage(m);
  }

  onMessage(cb: (m: ServerMessage) => void): void {
    this.listeners.push(cb);
  }
}
