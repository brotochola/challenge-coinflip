import { isCalm } from '../calm.ts';
import { createScreenCanvas, fitScreenCanvas } from './screenCanvas.ts';

const PIECES = 90;
/** More rain while it still falls adds to it, up to this many pieces. */
const MOST_PIECES = 270;
/** White, and two greys that read as paper turned away from the light. */
const COLORS = ['#fff', '#fff', '#fff', '#e8e5f0', '#cfcadd'];

type Piece = {
  x: number;
  /** Where it starts, above the window, in CSS pixels from its top. */
  y: number;
  /** Pixels per second down. Paper falls at an even speed, the air does not let it go faster. */
  fall: number;
  sway: number;
  swaySpeed: number;
  /** Radians per second around itself, and around its length, which makes it look like it flips. */
  turn: number;
  flip: number;
  phase: number;
  width: number;
  height: number;
  color: string;
  start: number;
};

const between = (low: number, high: number) => low + Math.random() * (high - low);

/**
 * Bits of white paper that fall from the top of the window, as from the stands of a football ground.
 * Drawn on one canvas, and not for who asked for less motion.
 */
export class PaperRain {
  readonly root = createScreenCanvas('paper-rain');
  private readonly _context = this.root.getContext('2d')!;
  private _pieces: Piece[] = [];
  private _frame = 0;

  fall(): void {
    if (isCalm) return;
    // One pixel per CSS pixel is enough for paper that turns and falls.
    this._fit();
    const width = window.innerWidth;
    const height = window.innerHeight;
    const size = Math.min(width, height);
    const now = performance.now();
    const room = Math.max(0, Math.min(PIECES, MOST_PIECES - this._pieces.length));
    for (let index = 0; index < room; index += 1) {
      const pieceWidth = Math.max(4, size * between(0.009, 0.016));
      this._pieces.push({
        x: between(0, width),
        // Spread above the window, so that they come down as a stream and not as a line.
        y: -between(0.02, 0.6) * height,
        fall: between(0.28, 0.45) * height,
        sway: between(0.01, 0.035) * width,
        swaySpeed: between(1.5, 3),
        turn: between(-4, 4),
        flip: between(5, 11),
        phase: between(0, Math.PI * 2),
        width: pieceWidth,
        height: pieceWidth * between(1.2, 1.9),
        color: COLORS[index % COLORS.length]!,
        start: now,
      });
    }
    if (this._frame !== 0) return;
    window.addEventListener('resize', this._fit);
    this._frame = requestAnimationFrame(this._draw);
  }

  /** The canvas follows the window while the paper falls. */
  private readonly _fit = (): void => {
    fitScreenCanvas(this.root, 1);
  };

  private readonly _draw = (now: number): void => {
    const context = this._context;
    const { width, height } = this.root;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, width, height);
    this._pieces = this._pieces.filter((piece) => this._drawPiece(piece, (now - piece.start) / 1000, height));
    if (this._pieces.length > 0) {
      this._frame = requestAnimationFrame(this._draw);
    } else {
      this._frame = 0;
      window.removeEventListener('resize', this._fit);
    }
  };

  /** Draws the piece, and says whether it is still on its way down. */
  private _drawPiece(piece: Piece, seconds: number, height: number): boolean {
    const y = piece.y + piece.fall * seconds;
    if (y > height + piece.height) return false;
    const x = piece.x + piece.sway * Math.sin(piece.swaySpeed * seconds + piece.phase);
    const angle = piece.turn * seconds + piece.phase;
    // Seen from the front, a piece that flips over only gets narrower and wider.
    const flip = Math.cos(piece.flip * seconds + piece.phase);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    this._context.setTransform(cos * flip, sin * flip, -sin, cos, x, y);
    this._context.fillStyle = piece.color;
    this._context.fillRect(-piece.width / 2, -piece.height / 2, piece.width, piece.height);
    return true;
  }
}
