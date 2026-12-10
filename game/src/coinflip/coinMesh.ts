/** One unit is the radius of the coin. Heads looks towards +z. */
export const HALF_THICKNESS = 0.075;

const SEGMENTS = 128;
const FACE_RADIUS = 0.972;
const BEVEL = 0.022;

/** Which part of the coin a point belongs to. The shader reads it to know what it is made of. */
export const PART = { heads: 0, tails: 1, headsRim: 2, tailsRim: 3, edge: 4 } as const;

export type CoinMesh = { position: Float32Array; normal: Float32Array; part: Float32Array; index: Uint16Array };

/** The whole coin as one mesh, so it is one draw call. */
export function buildCoin(): CoinMesh {
  const position: number[] = [];
  const normal: number[] = [];
  const part: number[] = [];
  const index: number[] = [];

  /** A surface made by turning a line around the axis. Each point is radius, height, and its normal. */
  const revolve = (kind: number, line: [radius: number, z: number, outwards: number, up: number][]) => {
    const first = part.length;
    for (const [radius, z, outwards, up] of line) {
      const length = Math.hypot(outwards, up);
      for (let segment = 0; segment <= SEGMENTS; segment += 1) {
        const angle = (segment / SEGMENTS) * 2 * Math.PI;
        position.push(Math.cos(angle) * radius, Math.sin(angle) * radius, z);
        normal.push((Math.cos(angle) * outwards) / length, (Math.sin(angle) * outwards) / length, up / length);
        part.push(kind);
      }
    }
    const row = SEGMENTS + 1;
    for (let step = 0; step < line.length - 1; step += 1) {
      for (let segment = 0; segment < SEGMENTS; segment += 1) {
        const at = first + step * row + segment;
        index.push(at, at + 1, at + row, at + 1, at + row + 1, at + row);
      }
    }
  };

  for (const [face, rim, side] of [[PART.heads, PART.headsRim, 1], [PART.tails, PART.tailsRim, -1]] as const) {
    const z = HALF_THICKNESS * side;
    revolve(face, [[0, z, 0, side], [FACE_RADIUS, z, 0, side]]);
    revolve(rim, [
      [FACE_RADIUS - 0.002, z, 0, side],
      [1 - BEVEL * 0.7, z, 0.35, side],
      [1 - BEVEL * 0.25, z - BEVEL * 0.3 * side, 1, side],
      [1, z - BEVEL * side, 1, 0],
    ]);
  }
  revolve(PART.edge, [[1, HALF_THICKNESS - BEVEL, 1, 0], [1, BEVEL - HALF_THICKNESS, 1, 0]]);

  return { position: new Float32Array(position), normal: new Float32Array(normal), part: new Float32Array(part), index: new Uint16Array(index) };
}
