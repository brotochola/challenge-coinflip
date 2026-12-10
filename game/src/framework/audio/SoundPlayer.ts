/** Writes one sound into `out`, starting at the time `at`. `strength` goes from 0 to 1. */
export type Sound = (context: BaseAudioContext, out: AudioNode, at: number, strength: number) => void;

/**
 * Plays the sounds of a game. They are made by code in the moment, so there is nothing to download and
 * the first one is ready as soon as the player touches something.
 *
 * Phones keep a page silent until the player taps it. Every tap wakes it up if it is asleep, and not
 * only the first one, because the phone can put it to sleep again: a call, or another app.
 */
export class SoundPlayer {
  private _context: AudioContext | null = null;
  private _out: AudioNode | null = null;
  private _isOn: boolean;

  constructor(isOn: boolean) {
    this._isOn = isOn;
    // Before any button hears its own click, so that the sound of that tap is not lost.
    for (const tap of ['click', 'touchend', 'keydown']) document.addEventListener(tap, () => this._wake(), { capture: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void this._context?.suspend();
      else if (this._isOn) void this._context?.resume();
    });
  }

  get isOn(): boolean {
    return this._isOn;
  }

  /** From a tap, or the browser may not let it start. Turning it off cuts what is playing. */
  set isOn(on: boolean) {
    this._isOn = on;
    if (on) this._wake();
    else void this._context?.suspend();
  }

  play(sound: Sound, strength = 1): void {
    if (!this._isOn || document.hidden || this._context === null || this._out === null) return;
    sound(this._context, this._out, this._context.currentTime, strength);
  }

  private _wake(): void {
    if (!this._isOn) return;
    if (this._context === null) {
      this._context = new AudioContext({ latencyHint: 'interactive' });
      // Two sounds at once can be too loud for the speaker, and this keeps them from crackling.
      const limiter = this._context.createDynamicsCompressor();
      limiter.connect(this._context.destination);
      this._out = limiter;
    }
    if (this._context.state !== 'running') void this._context.resume();
  }
}
