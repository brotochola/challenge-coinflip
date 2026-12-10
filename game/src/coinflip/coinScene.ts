import {
  AmbientLight, BackSide, BoxGeometry, BufferAttribute, CircleGeometry, Color, CylinderGeometry, DataTexture,
  DirectionalLight, DoubleSide, Group, LatheGeometry, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping, PerspectiveCamera,
  PlaneGeometry, PMREMGenerator, RepeatWrapping, Scene, ShadowMaterial, SRGBColorSpace, Texture, Vector2, Vector3, WebGLRenderer,
} from 'three';
import type { Side } from './CoinRound.ts';

/** One unit is the radius of the coin when it is close to the player. */
export const HALF_THICKNESS = 0.075;
/** How much of the pitch the camera sees from above. The photo is flatter, but then a coin on it would be a line. */
export const FLOOR_TILT = (20 * Math.PI) / 180;
/** Straight up from the pitch. */
export const FLOOR_NORMAL = new Vector3(0, Math.cos(FLOOR_TILT), Math.sin(FLOOR_TILT));

const FIELD_OF_VIEW = 28;
const REEDS = 110;
const GOLD = new Color(1, 0.6, 0.16);
const SILVER = new Color(0.78, 0.82, 0.9);

export type FaceMaps = { normal: string; tint: string };
/** The places the coin goes through, in units. They follow the layout, so they change when the window does. */
export type Places = { hero: Vector3; top: Vector3; floor: Vector3 };

/**
 * What the coin reflects. Metal has no colour of its own to show: it looks like gold because there
 * are lights around it to turn golden, and dark places between them.
 */
function stadium(): Scene {
  const scene = new Scene();
  scene.add(new Mesh(new BoxGeometry(60, 60, 60), new MeshBasicMaterial({ color: new Color(0.06, 0.045, 0.11), side: BackSide })));
  /** A lit panel in a direction, seen from the coin. `across` and `up` are in degrees. */
  const add = (color: [number, number, number], across: number, up: number, width: number, height: number) => {
    const light = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ color: new Color(...color), side: DoubleSide }));
    const [a, u] = [(across * Math.PI) / 180, (up * Math.PI) / 180];
    light.position.set(Math.sin(a) * Math.cos(u), Math.sin(u), Math.cos(a) * Math.cos(u)).multiplyScalar(14);
    light.lookAt(0, 0, 0);
    scene.add(light);
  };
  // Behind the player, for when the coin faces them: a bright band above, and dimmer light below it.
  add([2.6, 2.45, 2.2], 0, 33, 18, 5);
  add([1.15, 1.05, 0.95], 0, 8, 22, 8);
  add([0.5, 0.42, 0.45], 0, -22, 22, 8);
  // The far stand, for when it lies on the pitch: rows of light with dark in between.
  add([1.5, 1.35, 1.2], 180, 33, 26, 4.5);
  add([5.5, 5.1, 4.6], 180, 47, 20, 1.6);
  add([0.8, 0.7, 0.75], 180, 14, 26, 4);
  // Overhead, and what the pitch sends back up.
  add([1.3, 1.25, 1.35], 0, 88, 12, 7);
  add([0.34, 0.33, 0.22], 0, -88, 40, 40);
  // The floodlights: small and very bright, for the glints.
  for (const across of [-62, -38, 38, 62, 142, 218]) add([42, 39, 34], across, 38, 2, 0.8);
  // The colours of the house, only from the sides.
  add([3.4, 0.9, 7], -92, 4, 7, 7);
  add([1.4, 0.9, 7.5], 92, 4, 7, 7);
  return scene;
}

/** The ridges of the edge, as a strip of normals: up one side, down the other. */
function reeds(): DataTexture {
  const width = 32;
  const data = new Uint8Array(width * 4);
  for (let x = 0; x < width; x += 1) {
    const slope = Math.cos((x / width) * 2 * Math.PI) * 0.75;
    const length = Math.hypot(slope, 1);
    data.set([(slope / length / 2 + 0.5) * 255, 127, (1 / length / 2 + 0.5) * 255, 255], x * 4);
  }
  const texture = new DataTexture(data, width, 1);
  texture.wrapS = RepeatWrapping;
  texture.repeat.set(REEDS, 1);
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

async function loadTexture(url: string, isColor: boolean): Promise<Texture> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const texture = new Texture(image);
  texture.anisotropy = 8;
  if (isColor) texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/** A flat disc whose light behaves as if it were slightly domed. A perfectly flat mirror shows a single colour. */
function faceGeometry(): CircleGeometry {
  const geometry = new CircleGeometry(0.972, 96);
  const position = geometry.getAttribute('position');
  const normal = new Float32Array(position.count * 3);
  const uv = new Float32Array(position.count * 2);
  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index);
    const y = position.getY(index);
    const length = Math.hypot(x * 0.2, y * 0.2, 1);
    normal.set([(x * 0.2) / length, (y * 0.2) / length, 1 / length], index * 3);
    uv.set([x / 2 + 0.5, y / 2 + 0.5], index * 2);
  }
  geometry.setAttribute('normal', new BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  return geometry;
}

/** The coin, the pitch that gets its shadow, and the lights of the stadium. It draws, and does not know why. */
export class CoinScene {
  readonly coin = new Group();
  readonly places: Places = { hero: new Vector3(), top: new Vector3(), floor: new Vector3() };
  private readonly _renderer: WebGLRenderer;
  private readonly _scene = new Scene();
  private readonly _camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 200);
  private readonly _key = new DirectionalLight(new Color(1, 0.96, 0.9), 2.4);
  private readonly _floor = new Mesh(new PlaneGeometry(16, 16), new ShadowMaterial({ opacity: 0.6 }));

  constructor(canvas: HTMLCanvasElement) {
    this._renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    this._renderer.toneMapping = NeutralToneMapping;
    this._renderer.toneMappingExposure = 1;
    this._renderer.shadowMap.enabled = true;

    this._key.castShadow = true;
    this._key.shadow.mapSize.set(1024, 1024);
    this._key.shadow.radius = 5;
    this._key.shadow.normalBias = 0.02;
    Object.assign(this._key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 40 });
    this._floor.receiveShadow = true;
    this._scene.add(this.coin, this._floor, this._key, this._key.target, new AmbientLight(0xffffff, 0.2));

    const surroundings = new PMREMGenerator(this._renderer);
    this._scene.environment = surroundings.fromScene(stadium(), 0.03).texture;
    surroundings.dispose();
  }

  async load(faces: Record<Side, FaceMaps>): Promise<void> {
    const metal = async ({ normal, tint }: FaceMaps, color: Color) => new MeshStandardMaterial({
      color, metalness: 1, roughness: 0.27, normalMap: await loadTexture(normal, false), normalScale: new Vector2(1.25, 1.25), map: await loadTexture(tint, true),
    });
    const [gold, silver] = await Promise.all([metal(faces.heads, GOLD), metal(faces.tails, SILVER)]);
    const heads = new Mesh(faceGeometry().translate(0, 0, HALF_THICKNESS), gold);
    const tails = new Mesh(faceGeometry().translate(0, 0, HALF_THICKNESS).rotateX(Math.PI), silver);

    const bevel = 0.022;
    const rim = (color: Color) => new Mesh(
      new LatheGeometry([
        new Vector2(1, HALF_THICKNESS - bevel), new Vector2(0.994, HALF_THICKNESS - bevel * 0.35),
        new Vector2(0.984, HALF_THICKNESS), new Vector2(0.97, HALF_THICKNESS),
      ], 128).rotateX(Math.PI / 2),
      new MeshStandardMaterial({ color, metalness: 1, roughness: 0.25 }),
    );
    const front = rim(GOLD);
    const back = rim(SILVER);
    back.rotation.x = Math.PI;
    const edge = new Mesh(
      new CylinderGeometry(1, 1, (HALF_THICKNESS - bevel) * 2, 128, 1, true).rotateX(Math.PI / 2),
      new MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.3, normalMap: reeds() }),
    );
    for (const part of [heads, tails, front, back, edge]) part.castShadow = true;
    this.coin.add(heads, tails, front, back, edge);
  }

  /**
   * Puts the scene where the layout says: the coin in the middle of `stage`, with that `radius`, and
   * the pitch at its bottom. Everything in CSS pixels, relative to the canvas.
   */
  resize(width: number, height: number, stage: { x: number; y: number; width: number; height: number }, radius: number): void {
    this._renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this._renderer.setSize(width, height, false);
    const distance = height / 2 / Math.tan((FIELD_OF_VIEW * Math.PI) / 360) / radius;
    this._camera.aspect = width / height;
    this._camera.position.z = distance;
    this._camera.updateProjectionMatrix();

    /** The point that is seen at that pixel when the coin looks `scale` times its size. */
    const place = (target: Vector3, x: number, y: number, scale: number) => target.set((x - width / 2) / radius / scale, (height / 2 - y) / radius / scale, distance * (1 - 1 / scale));
    const centerX = stage.x + stage.width / 2;
    place(this.places.hero, centerX, stage.y + stage.height / 2, 1);
    place(this.places.top, centerX, stage.y + radius * 0.75, 0.8);
    place(this.places.floor, centerX, stage.y + stage.height * 0.92, 0.72);

    const { floor } = this.places;
    this._floor.position.copy(floor);
    this._floor.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), FLOOR_NORMAL);
    this._key.target.position.copy(floor);
    this._key.position.copy(floor).addScaledVector(FLOOR_NORMAL, 18).add(new Vector3(-4, 0, 3));
  }

  /** The higher the coin, the weaker its shadow. */
  set height(height: number) {
    this._floor.material.opacity = 0.62 / (1 + height * 0.45);
  }

  render(): void {
    this._renderer.render(this._scene, this._camera);
  }
}
