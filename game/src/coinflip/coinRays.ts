import { createNode } from '../framework/ui/UIElement.ts';

/** Pixels across. The rays are soft and they turn, so a small picture shown large looks the same. */
const SIZE = 512;

type Rays = {
  color: string;
  /** Degrees from one ray to the next. */
  every: number;
  /** Degrees of full colour in each ray, and of soft edge on each side of it. */
  solid: number;
  soft: number;
};

/**
 * One layer of the light of a win: rays all around, fading out towards the rim.
 *
 * It is drawn once, into a small canvas that the browser then only scales and turns. Drawn by the
 * browser as a gradient under a mask, at two and a half times the size of the coin, it took a phone two
 * or three frames to paint, right when the win appears.
 */
export function drawRays({ color, every, solid, soft }: Rays): HTMLCanvasElement {
  const canvas = createNode('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext('2d');
  if (context === null) return canvas;
  const middle = SIZE / 2;
  // The same colour with no alpha, so the edges do not turn grey on the way.
  const clear = `${color}00`;
  const turn = context.createConicGradient(0, middle, middle);
  for (let start = 0; start < 360; start += every) {
    turn.addColorStop(start / 360, color);
    turn.addColorStop((start + solid) / 360, color);
    turn.addColorStop((start + solid + soft) / 360, clear);
    turn.addColorStop((start + every - soft) / 360, clear);
  }
  turn.addColorStop(1, color);
  context.fillStyle = turn;
  context.fillRect(0, 0, SIZE, SIZE);
  // Strong up to 40 % of the way out, then gone by the rim.
  const fade = context.createRadialGradient(middle, middle, 0, middle, middle, middle);
  fade.addColorStop(0.4, '#000d');
  fade.addColorStop(1, '#0000');
  context.globalCompositeOperation = 'destination-in';
  context.fillStyle = fade;
  context.fillRect(0, 0, SIZE, SIZE);
  return canvas;
}
