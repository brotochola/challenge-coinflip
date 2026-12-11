/** Writes one sound into `out`, starting at the time `at`. `strength` goes from 0 to 1. */
export type Sound = (context: BaseAudioContext, out: AudioNode, at: number, strength: number) => void;

/** No sound lasts longer than this. */
const LONGEST_SECONDS = 2;
const SAMPLE_RATE = 48_000;

/**
 * Plays the sounds of a game. They are made by code, so there is nothing to download and the first one
 * is ready as soon as the player touches something.
 *
 * Each sound is played from a recording of it, made once and in the background: the win, made note by
 * note, took a phone about 10 ms, right when the win appears. Until its recording is ready, a sound is
 * made in the moment as before.
 *
 * Phones keep a page silent until the player taps it. Every tap wakes it up if it is asleep, and not
 * only the first one, because the phone can put it to sleep again: a call, or another app.
 */
export class SoundPlayer {
  private _context: AudioContext | null = null;
  private _out: AudioNode | null = null;
  private _isOn: boolean;
  private readonly _recordings = new Map<Sound, Map<number, AudioBuffer | null>>();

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

  /** Records a sound now, so that it plays from its recording even the first time. */
  prepare(sound: Sound): void {
    this._recording(sound, 1);
  }

  play(sound: Sound, strength = 1): void {
    if (!this._isOn || document.hidden || this._context === null || this._out === null) return;
    const recording = this._recording(sound, strength);
    if (recording === null) {
      sound(this._context, this._out, this._context.currentTime, strength);
      return;
    }
    const source = this._context.createBufferSource();
    source.buffer = recording;
    source.connect(this._out);
    source.start();
  }

  /** The recording of a sound at that strength, or null while it is being made. */
  private _recording(sound: Sound, strength: number): AudioBuffer | null {
    let byStrength = this._recordings.get(sound);
    if (byStrength === undefined) this._recordings.set(sound, (byStrength = new Map()));
    const recording = byStrength.get(strength);
    if (recording !== undefined) return recording;
    byStrength.set(strength, null);
    // If it fails, the sound stays as it was: made in the moment.
    record(sound, strength).then((made) => byStrength.set(strength, made), () => {});
    return null;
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

async function record(sound: Sound, strength: number): Promise<AudioBuffer> {
  const studio = new OfflineAudioContext(1, LONGEST_SECONDS * SAMPLE_RATE, SAMPLE_RATE);
  sound(studio, studio.destination, 0, strength);
  const whole = await studio.startRendering();
  // Without the silence at the end, which would only take memory.
  const samples = whole.getChannelData(0);
  let end = samples.length;
  while (end > 1 && Math.abs(samples[end - 1]!) < 0.0001) end -= 1;
  const recording = new AudioBuffer({ numberOfChannels: 1, length: end, sampleRate: SAMPLE_RATE });
  recording.copyToChannel(samples.subarray(0, end), 0);
  return recording;
}
