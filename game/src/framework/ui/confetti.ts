import { isCalm } from '../calm.ts';
import { createNode } from './UIElement.ts';

const PIECES = 60;
const COLORS = ['#ffc83d', '#ffe9a8', '#ae18ff', '#5228ff', '#2ee59d', '#fff'];
const DEGREES = Math.PI / 180;
/** How much wider and taller than the element the paper can fly. */
const ROOM = 2;
/** The last part of each flight, in which the piece fades out. */
const FADE = 0.2;

type Piece = {
  color: string;
  seconds: number;
  /** Speeds in pixels per second, and the turn in radians per second. */
  sideways: number;
  up: number;
  turn: number;
  /** The direction of the axis it turns around, of length 1. */
  axis: [x: number, y: number, z: number];
};

const between = (low: number, high: number) => low + Math.random() * (high - low);

/**
 * Paper thrown from the middle of an element, drawn on one canvas.
 *
 * With one element per piece, a phone stopped for about 50 ms to make the sixty of them, right when
 * the win appears. It is only decoration, so it does not run for who asked for less motion.
 */
export class Confetti {
  readonly root = createNode('canvas', { class: 'confetti' });
  private readonly _context = this.root.getContext('2d')!;
  private _pieces: Piece[] = [];
  private _gravity = 0;
  private _pieceWidth = 0;
  private _start = 0;
  private _frame = 0;

  throw(): void {
    if (isCalm) return;
    const { clientWidth, clientHeight } = this.root.parentElement!;
    // One pixel per CSS pixel is enough for paper that turns and falls.
    // A new size empties the canvas and makes it again, which took a phone a few milliseconds of the win.
    if (this.root.width !== clientWidth * ROOM) this.root.width = clientWidth * ROOM;
    if (this.root.height !== clientHeight * ROOM) this.root.height = clientHeight * ROOM;
    const size = Math.min(clientWidth, clientHeight);
    this._gravity = 2.3 * size;
    this._pieceWidth = Math.max(8, size * 0.015);
    this._pieces = Array.from({ length: PIECES }, (_, index) => {
      const axis = [between(-1, 1), between(-1, 1), between(-0.4, 0.4)] as const;
      const length = Math.hypot(...axis) || 1;
      const seconds = between(1.3, 2.1);
      return {
        color: COLORS[index % COLORS.length]!,
        seconds,
        sideways: between(-0.75, 0.75) * size,
        up: between(0.7, 1.75) * size,
        turn: (between(360, 1080) * DEGREES) / seconds,
        axis: [axis[0] / length, axis[1] / length, axis[2] / length],
      };
    });
    this._start = performance.now();
    cancelAnimationFrame(this._frame);
    this._frame = requestAnimationFrame(this._draw);
  }

  private readonly _draw = (now: number): void => {
    const time = Math.max(0, now - this._start) / 1000;
    const context = this._context;
    const { width, height } = this.root;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, width, height);
    this._pieces = this._pieces.filter((piece) => time < piece.seconds);
    for (const piece of this._pieces) this._drawPiece(piece, time, width / 2, height * 0.5);
    if (this._pieces.length > 0) this._frame = requestAnimationFrame(this._draw);
  };

  private _drawPiece({ color, seconds, sideways, up, turn, axis: [x, y, z] }: Piece, time: number, centerX: number, centerY: number): void {
    // A turn around any axis, seen from the front: the part of its matrix that stays on the screen.
    const cos = Math.cos(turn * time);
    const sin = Math.sin(turn * time);
    const rest = 1 - cos;
    // A throw like any other: an even sideways speed, and a fall that gets faster.
    this._context.setTransform(
      cos + x * x * rest, x * y * rest + z * sin,
      x * y * rest - z * sin, cos + y * y * rest,
      centerX + sideways * time, centerY + (this._gravity * time ** 2) / 2 - up * time,
    );
    this._context.globalAlpha = Math.min(1, (seconds - time) / (seconds * FADE));
    this._context.fillStyle = color;
    const width = this._pieceWidth;
    this._context.fillRect(-width / 2, -width * 0.8, width, width * 1.6);
  }
}
