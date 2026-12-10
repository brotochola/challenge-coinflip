type Listener<T> = (value: T) => void;

/** Typed events. `TEvents` maps each event name to the value it carries. */
export class Emitter<TEvents> {
  private readonly _listeners = new Map<keyof TEvents, Set<Listener<never>>>();

  /** Returns a function that removes the listener. */
  on<K extends keyof TEvents>(event: K, listener: Listener<TEvents[K]>): () => void {
    const listeners = this._listeners.get(event) ?? new Set();
    this._listeners.set(event, listeners);
    listeners.add(listener as Listener<never>);
    return () => listeners.delete(listener as Listener<never>);
  }

  protected emit<K extends keyof TEvents>(event: K, value: TEvents[K]): void {
    for (const listener of this._listeners.get(event) ?? []) (listener as Listener<TEvents[K]>)(value);
  }
}
