import type { Socket } from './net/ServerConnection.ts';

/** What the script in index.html leaves ready while this code is still on its way. */
type Early = { url: string; socket: WebSocket };

declare global {
  interface Window { earlySocket?: Early }
}

/**
 * The socket index.html opened before any code arrived, or a new one if that does not serve: it is for
 * another address, or it is already closed. It serves only once, so a reconnection always opens its own.
 */
export function openSocket(url: string): Socket {
  const early = window.earlySocket;
  delete window.earlySocket;
  if (early === undefined) return new WebSocket(url);
  if (early.url !== url || early.socket.readyState > WebSocket.OPEN) {
    early.socket.close();
    return new WebSocket(url);
  }
  // It opened before anyone was listening, so the news is given again.
  if (early.socket.readyState === WebSocket.OPEN) queueMicrotask(() => early.socket.onopen?.(new Event('open')));
  return early.socket;
}
