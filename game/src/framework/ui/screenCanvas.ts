import { createNode } from './UIElement.ts';

/** A canvas over the whole window for decoration. Taps go through it to whatever is below. */
export const createScreenCanvas = (name: string): HTMLCanvasElement => createNode('canvas', { class: `screen-canvas ${name}` });

/**
 * Makes `canvas` as big as the window, at up to `maxRatio` pixels per CSS pixel, and returns the ratio
 * it got. A new size empties the canvas and makes it again, so it only changes when the window did.
 */
export function fitScreenCanvas(canvas: HTMLCanvasElement, maxRatio: number): number {
  const ratio = Math.min(maxRatio, window.devicePixelRatio || 1);
  const width = Math.round(window.innerWidth * ratio);
  const height = Math.round(window.innerHeight * ratio);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  return ratio;
}
