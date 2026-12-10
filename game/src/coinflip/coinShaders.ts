import { PART } from './coinMesh.ts';
import { reflectedLight } from './stadiumLight.ts';

export const coinVertex = /* glsl */ `#version 300 es
in vec3 position;
in vec3 normal;
in float part;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
out vec3 vLocal, vNormal, vWorld;
flat out int vPart;
void main() {
  vLocal = position;
  vNormal = normal;
  vPart = int(part + 0.5);
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

/**
 * Polished metal: one mirror-like reflection of the stadium, tinted by the metal. There is no other
 * light to add, because metals do not scatter any.
 */
export const coinFragment = /* glsl */ `#version 300 es
precision highp float;
in vec3 vLocal, vNormal, vWorld;
flat in int vPart;
uniform mat4 modelMatrix;
uniform vec3 cameraPosition;
uniform sampler2D relief, stadium;
out vec4 color;

const vec3 GOLD = vec3(1.0, 0.6, 0.16);
const vec3 SILVER = vec3(0.78, 0.82, 0.9);
const float RELIEF = 1.25;
const float REEDS = 110.0;
/** A perfectly flat mirror shows a single colour, so the light behaves as if the faces were a bit domed. */
const float DOME = 0.2;

${reflectedLight}

/** Keeps gold golden where it is brightest, instead of turning it white. (Khronos PBR Neutral.) */
vec3 toScreen(vec3 light) {
  float low = min(light.r, min(light.g, light.b));
  light -= low < 0.08 ? low - 6.25 * low * low : 0.04;
  float peak = max(light.r, max(light.g, light.b));
  if (peak > 0.76) {
    float squeezed = 1.0 - 0.0576 / (peak - 0.52);
    light *= squeezed / peak;
    light = mix(vec3(squeezed), light, 1.0 / (0.15 * (peak - squeezed) + 1.0));
  }
  return mix(light * 12.92, 1.055 * pow(max(light, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, light));
}

vec2 slopeAt(vec2 cell, float blur) {
  return vec2(texture(relief, cell, blur).r, texture(relief, cell + vec2(1.0 / 3.0, 0.0), blur).r) * 2.0 - 256.0 / 255.0;
}

void main() {
  bool isGold = vPart == ${PART.heads} || vPart == ${PART.headsRim} || vPart == ${PART.edge};
  vec3 metal = isGold ? GOLD : SILVER;
  vec3 normal = normalize(vNormal);

  if (vPart <= ${PART.tails}) {
    float side = isGold ? 1.0 : -1.0;
    vec2 at = vec2(vLocal.x, vLocal.y * side);
    // One picture holds both faces, one above the other: the slope across, the slope up, and how dark the
    // metal is. In separate greys, because colour is what image compression throws away first.
    vec2 cell = (at * 0.5 + 0.5 + vec2(0.0, isGold ? 1.0 : 0.0)) / vec2(3.0, 2.0);
    vec2 tilt = slopeAt(cell, 0.0);
    // Image compression leaves faint squares where the metal is almost flat, and a mirror makes them
    // easy to see. There, a blurred copy says the same without them.
    vec2 smoothed = slopeAt(cell, 3.0);
    tilt = mix(smoothed, tilt, smoothstep(0.02, 0.07, length(tilt - smoothed)));
    float tint = texture(relief, cell + vec2(2.0 / 3.0, 0.0)).r;
    metal *= tint * tint;
    vec2 slope = tilt / sqrt(max(1.0 - dot(tilt, tilt), 0.05)) * RELIEF + at * DOME;
    normal = normalize(vec3(slope.x, slope.y * side, side));
  } else if (vPart == ${PART.edge}) {
    float turn = atan(vLocal.y, vLocal.x) * REEDS;
    // Too small to be seen, the ridges would only flicker. They fade into an even edge.
    float visible = 1.0 - smoothstep(1.2, 3.0, fwidth(vLocal.x * REEDS) + fwidth(vLocal.y * REEDS));
    normal = normalize(normal + vec3(-normal.y, normal.x, 0.0) * cos(turn) * 0.75 * visible);
    metal *= 1.0 - 0.45 * visible * (0.5 - 0.5 * sin(turn));
  }

  normal = normalize(mat3(modelMatrix) * normal);
  vec3 eye = normalize(cameraPosition - vWorld);
  float facing = clamp(dot(normal, eye), 0.0, 1.0);
  vec3 tinted = metal + (1.0 - metal) * pow(1.0 - facing, 5.0);
  // A mirror turns the light twice as much as it turns itself.
  float spread = 2.0 * max(length(dFdx(normal)), length(dFdy(normal)));
  color = vec4(toScreen(reflectedLight(stadium, reflect(-eye, normal), spread) * tinted), 1.0);
}`;

export const pitchVertex = /* glsl */ `#version 300 es
in vec3 position;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
out vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

/**
 * The shadow of the coin on the pitch, worked out and not drawn: seen from the light, a coin is an
 * ellipse with a bit of thickness, and the only question is how far from it each point is. It costs
 * nothing next to a shadow map, and it is as soft as the coin is high.
 */
export const pitchFragment = /* glsl */ `#version 300 es
precision highp float;
in vec3 vWorld;
uniform vec3 coinCenter, coinAxis, toLight;
uniform float coinHalfThickness, coinHeight;
out vec4 color;
void main() {
  vec3 offset = vWorld - coinCenter;
  offset -= toLight * dot(offset, toLight);
  float open = abs(dot(coinAxis, toLight));
  vec3 side = cross(coinAxis, toLight);
  side = length(side) > 0.001 ? normalize(side) : normalize(cross(toLight, vec3(0.0, 0.0, 1.0)));
  vec2 at = abs(vec2(dot(offset, side), dot(offset, cross(side, toLight))));
  at.y = max(0.0, at.y - coinHalfThickness * sqrt(1.0 - open * open));
  float flatness = max(open, 0.04);
  vec2 scaled = vec2(at.x, at.y / flatness);
  float reach = length(scaled);
  float distance = reach < 0.001 ? -flatness : (reach - 1.0) * reach / length(vec2(scaled.x, scaled.y / flatness));
  float soft = 0.05 + 0.13 * coinHeight;
  float shade = 1.0 - smoothstep(-soft, soft, distance);
  color = vec4(0.0, 0.0, 0.0, shade * 0.72 / (1.0 + coinHeight * 0.45));
}`;
