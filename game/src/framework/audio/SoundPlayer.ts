/** The sounds the framework itself plays, when the game gives it files for them. */
export type FrameworkSound = 'click' | 'toggleOn' | 'toggleOff' | 'alert' | 'count' | 'countEnd';

/** Each name, with one file or several. With several, each time plays one of them, never the same twice in a row. */
export type SoundFiles = Partial<Record<FrameworkSound, string | string[]>> & Record<string, string | string[]>;

type PlayOptions = {
  /** From 0 to 1. */
  gain?: number;
  /** Seconds from now. */
  delay?: number;
  /** Seconds, if it has to end before its file does. It ends with a short fade, not a cut. */
  lasts?: number;
};

/** How far each one-shot moves its pitch up or down, so that the same file does not sound twice the same. */
const PITCH_JITTER = 0.03;
/** Below this, a sample is the silence that an encoder adds at the start and the end of a file. */
const SILENCE = 1e-4;
/**
 * Decoding needs a context; this one does not ask the browser for the speakers, so it needs no tap.
 * The files hold nothing above 16 kHz (the encoder cuts it at this bitrate), so 32 kHz keeps all of it
 * and the decoded sounds take 10 MB of memory instead of 14.
 */
const DECODE_RATE = 32_000;

/**
 * Plays the recorded sounds of a game. They are downloaded once the game can already be played, so that
 * they never delay the first bet, and decoded once. A sound that has not arrived yet does not play.
 *
 * Phones keep a page silent until the player taps it. Every tap wakes it up if it is asleep, and not
 * only the first one, because the phone can put it to sleep again: a call, or another app.
 */
export class SoundPlayer {
  private _context: AudioContext | null = null;
  private _out: AudioNode | null = null;
  private _isOn: boolean;
  private readonly _buffers = new Map<string, AudioBuffer[]>();
  private readonly _last = new Map<string, AudioBuffer>();
  private readonly _playing = new Map<string, Set<Voice>>();
  private readonly _loops = new Map<string, Loop>();
  private _loading = false;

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

  /** From a tap, or the browser may not let it start. Turning it off silences everything at once, loops too. */
  set isOn(on: boolean) {
    this._isOn = on;
    if (on) this._wake();
    else void this._context?.suspend();
  }

  /**
   * Downloads and decodes every file, only once. They are asked for in the order given, so what is
   * needed first should go first, and each one can play as soon as it is here.
   */
  async load(files: SoundFiles): Promise<void> {
    if (this._loading) return;
    this._loading = true;
    const decoder = new OfflineAudioContext(1, 1, DECODE_RATE);
    await Promise.all(Object.entries(files).map(async ([name, urls]) => {
      try {
        const buffers = await Promise.all([urls].flat().map(async (url) => decoder.decodeAudioData(await (await fetch(url)).arrayBuffer())));
        this._buffers.set(name, buffers);
        this._loops.get(name)?.refresh();
      } catch (error) {
        // A game without one of its sounds is still the same game.
        console.warn(`The sound "${name}" could not be loaded.`, error);
      }
    }));
  }

  /** Plays one of the files of `name` once. */
  play(name: string, { gain = 1, delay = 0, lasts }: PlayOptions = {}): void {
    if (!this._canPlay) return;
    const buffer = this._pick(name);
    if (buffer === null) return;
    const voice = this._voice(buffer, gain, 1 + (Math.random() * 2 - 1) * PITCH_JITTER);
    const at = this._context!.currentTime + delay;
    voice.source.start(at);
    if (lasts !== undefined) voice.end(at + lasts, 0.08);
    const playing = this._playing.get(name) ?? new Set<Voice>();
    playing.add(voice);
    this._playing.set(name, playing);
    voice.source.addEventListener('ended', () => playing.delete(voice));
  }

  /** Ends, with a fade of `seconds`, whatever `name` is playing. */
  cut(name: string, seconds = 0.3): void {
    const playing = this._playing.get(name);
    if (!playing || this._context === null) return;
    for (const voice of playing) voice.end(this._context.currentTime, seconds);
    playing.clear();
  }

  /** A sound that repeats with no seam for as long as its volume is above zero. It starts silent. */
  loop(name: string): Loop {
    let loop = this._loops.get(name);
    if (!loop) {
      loop = new Loop(() => this._startLoop(name));
      this._loops.set(name, loop);
    }
    return loop;
  }

  /** A context that is still starting is fine: what is asked now plays as soon as it does, which on the first tap is at once. */
  private get _canPlay(): boolean {
    return this._isOn && !document.hidden && this._context !== null;
  }

  private _pick(name: string): AudioBuffer | null {
    const buffers = this._buffers.get(name);
    if (!buffers) return null;
    const choices = buffers.length > 1 ? buffers.filter((buffer) => buffer !== this._last.get(name)) : buffers;
    const buffer = choices[Math.floor(Math.random() * choices.length)]!;
    this._last.set(name, buffer);
    return buffer;
  }

  private _voice(buffer: AudioBuffer, gain: number, rate: number): Voice {
    const context = this._context!;
    const source = context.createBufferSource();
    const volume = context.createGain();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    volume.gain.value = gain;
    source.connect(volume).connect(this._out!);
    return new Voice(source, volume);
  }

  private _startLoop(name: string): Voice | null {
    const buffer = this._buffers.get(name)?.[0];
    if (!buffer || this._context === null) return null;
    const voice = this._voice(buffer, 0, 1);
    // From the first sound to the last one, without the encoder's silence at either end.
    const data = buffer.getChannelData(0);
    let first = 0;
    while (first < data.length && Math.abs(data[first]!) < SILENCE) first += 1;
    let last = data.length - 1;
    while (last > first && Math.abs(data[last]!) < SILENCE) last -= 1;
    voice.source.loop = true;
    voice.source.loopStart = first / buffer.sampleRate;
    voice.source.loopEnd = (last + 1) / buffer.sampleRate;
    voice.source.start(this._context.currentTime, voice.source.loopStart);
    return voice;
  }

  private _wake(): void {
    if (!this._isOn) return;
    if (this._context === null) {
      this._context = new AudioContext({ latencyHint: 'interactive' });
      // Many sounds at once can be too loud for the speaker, and this keeps them from crackling.
      const limiter = this._context.createDynamicsCompressor();
      limiter.connect(this._context.destination);
      this._out = limiter;
      for (const loop of this._loops.values()) loop.refresh();
    }
    if (this._context.state !== 'running') void this._context.resume();
  }
}

/** One playing file and its volume. */
class Voice {
  readonly source: AudioBufferSourceNode;
  readonly volume: GainNode;

  constructor(source: AudioBufferSourceNode, volume: GainNode) {
    this.source = source;
    this.volume = volume;
  }

  /** Moves the volume to `gain` in `seconds`, starting at the time `at` of the context. */
  fade(gain: number, seconds: number, at = this.volume.context.currentTime): void {
    const { gain: param } = this.volume;
    param.cancelScheduledValues(at);
    param.setValueAtTime(param.value, at);
    param.linearRampToValueAtTime(gain, at + seconds);
  }

  end(at: number, seconds: number): void {
    this.fade(0, seconds, at);
    this.source.stop(at + seconds + 0.02);
  }
}

/**
 * A layer that is always there and only changes its volume, such as a crowd. It keeps the volume that
 * was asked for even before its file arrives or the page can make sound, and takes it as soon as it can.
 */
export class Loop {
  private readonly _start: () => Voice | null;
  private _voice: Voice | null = null;
  private _gain = 0;

  constructor(start: () => Voice | null) {
    this._start = start;
  }

  /** Takes the volume to `gain`, from 0 to 1, in `seconds`. At zero it stops, and costs nothing. */
  fadeTo(gain: number, seconds: number): void {
    this._gain = gain;
    if (this._voice === null) {
      if (gain > 0) this._voice = this._start();
      if (this._voice === null) return;
    }
    if (gain > 0) {
      this._voice.fade(gain, seconds);
    } else {
      this._voice.end(this._voice.volume.context.currentTime, seconds);
      this._voice = null;
    }
  }

  /** Its file or the speakers may have just arrived. */
  refresh(): void {
    if (this._voice === null && this._gain > 0) this.fadeTo(this._gain, 1.5);
  }
}
