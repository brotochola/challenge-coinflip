export type Cancel = () => void;

/** Timers behind an interface, so a test can move thirty minutes forward at once. */
export interface Clock {
  schedule(ms: number, callback: () => void): Cancel;
}

export const realClock: Clock = {
  schedule(ms, callback) {
    const timer = setTimeout(callback, ms);
    return () => clearTimeout(timer);
  },
};
