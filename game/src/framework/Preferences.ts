/** What the player likes, kept in the browser. Nothing here can change a bet: the worst an edit can do is turn the sound on. */
export class Preferences {
  get(name: string, otherwise: boolean): boolean {
    try {
      const stored = localStorage.getItem(`preference:${name}`);
      return stored === null ? otherwise : stored === 'true';
    } catch {
      // Some embedded views block storage.
      return otherwise;
    }
  }

  set(name: string, value: boolean): void {
    try {
      localStorage.setItem(`preference:${name}`, String(value));
    } catch {
      // It lasts until the page closes.
    }
  }
}
