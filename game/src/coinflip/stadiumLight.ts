import { Mesh, Program, RenderTarget, Triangle } from 'ogl';
import type { OGLRenderingContext, Texture } from 'ogl';

/**
 * What the coin reflects: a small picture of everything around it, painted once by the graphics card.
 *
 * Metal has no colour of its own to show. It looks like gold because there are lights around it to
 * turn golden, and dark places between them. The lights are panels with soft edges, and that softness
 * is the roughness of the metal. The smaller copies of the picture are for where the relief is finer
 * than a pixel: there the shader takes a blurrier light instead of a flickering one.
 */

const WIDTH = 512;
const HEIGHT = 256;
/** The brightest light the picture can hold. It is stored as a square root, to keep detail in the dark. */
const PEAK = 12;
/** How rough the metal is, in degrees. */
const SOFTNESS = 5;

/** Colour, direction across and up, and size, with every angle in degrees. Zero is behind the player. */
type Panel = [color: [number, number, number], across: number, up: number, width: number, height: number];

const PANELS: Panel[] = [
  // Behind the player, for when the coin faces them: a bright band above, and dimmer light below it.
  [[2.6, 2.45, 2.2], 0, 33, 66, 20],
  [[1.15, 1.05, 0.95], 0, 8, 76, 32],
  [[0.5, 0.42, 0.45], 0, -22, 76, 32],
  // The far stand, for when it lies on the pitch: rows of light with dark in between.
  [[1.5, 1.35, 1.2], 180, 33, 86, 18],
  [[5.5, 5.1, 4.6], 180, 47, 71, 6.5],
  [[0.8, 0.7, 0.75], 180, 14, 86, 16],
  // Overhead, and what the pitch sends back up.
  [[1.3, 1.25, 1.35], 0, 88, 46, 28],
  [[0.34, 0.33, 0.22], 0, -88, 110, 110],
  // The floodlights: small and very bright, for the glints.
  ...[-62, -38, 38, 62, 142, 218].map((across): Panel => [[42, 39, 34], across, 38, 8, 3.3]),
  // The colours of the house, only from the sides.
  [[3.4, 0.9, 7], -92, 4, 28, 28],
  [[1.4, 0.9, 7.5], 92, 4, 28, 28],
];

const decimal = (value: number) => value.toFixed(4);

const paint = /* glsl */ `#version 300 es
precision highp float;
in vec2 at;
out vec4 color;
const float PI = 3.14159265;

vec3 towards(float across, float up) { return vec3(sin(across) * cos(up), sin(up), cos(across) * cos(up)); }
float rising(float x) { return 1.0 / (1.0 + exp(-1.7 * x)); }
/** How much of a light of that size is seen at an angle from its middle. */
float covered(float angle, float size) { return rising((angle + size / 2.0) / ${decimal(SOFTNESS)}) - rising((angle - size / 2.0) / ${decimal(SOFTNESS)}); }

vec3 panel(vec3 seen, vec3 light, float across, float up, float width, float height) {
  across = radians(across);
  up = radians(up);
  float ahead = dot(seen, towards(across, up));
  if (ahead <= 0.0) return vec3(0.0);
  return light * covered(degrees(atan(dot(seen, towards(across + PI / 2.0, 0.0)), ahead)), width)
    * covered(degrees(atan(dot(seen, towards(across, up + PI / 2.0)), ahead)), height);
}

void main() {
  vec3 seen = towards((at.x - 0.5) * 2.0 * PI, (at.y - 0.5) * PI);
  vec3 light = vec3(0.06, 0.045, 0.11);
${PANELS.map(([light, ...where]) => `  light += panel(seen, vec3(${light.map(decimal).join(', ')}), ${where.map(decimal).join(', ')});`).join('\n')}
  color = vec4(sqrt(min(light / ${decimal(PEAK)}, 1.0)), 1.0);
}`;

/** GLSL that reads the picture in a direction. \`spread\` is the angle a pixel covers, in radians. */
export const reflectedLight = /* glsl */ `
vec3 reflectedLight(sampler2D stadium, vec3 direction, float spread) {
  vec2 at = vec2(atan(direction.x, direction.z) / 6.2831853 + 0.5, asin(clamp(direction.y, -1.0, 1.0)) / 3.14159265 + 0.5);
  float blur = clamp(log2(max(spread * ${decimal(WIDTH / (2 * Math.PI))}, 1.0)), 0.0, 5.0);
  vec3 stored = textureLod(stadium, at, blur).rgb;
  return stored * stored * ${decimal(PEAK)};
}`;

export function paintStadium(gl: OGLRenderingContext): Texture {
  // Ten bits for each colour. With eight, the dark gradients show steps once the metal magnifies them.
  const { RGB10_A2, UNSIGNED_INT_2_10_10_10_REV } = gl as WebGL2RenderingContext;
  const target = new RenderTarget(gl, {
    width: WIDTH, height: HEIGHT, depth: false, internalFormat: RGB10_A2, type: UNSIGNED_INT_2_10_10_10_REV,
    minFilter: gl.LINEAR_MIPMAP_LINEAR, magFilter: gl.LINEAR, wrapS: gl.REPEAT,
  });
  const vertex = `#version 300 es
in vec2 uv, position;
out vec2 at;
void main() { at = uv; gl_Position = vec4(position, 0.0, 1.0); }`;
  const picture = new Mesh(gl, { geometry: new Triangle(gl), program: new Program(gl, { vertex, fragment: paint, depthTest: false }) });
  gl.renderer.render({ scene: picture, target });
  target.texture.bind();
  gl.generateMipmap(gl.TEXTURE_2D);
  return target.texture;
}
