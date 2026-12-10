import { Camera, Geometry, Mesh, Plane, Program, Renderer, Texture, Transform, Vec3 } from 'ogl';
import { buildCoin, HALF_THICKNESS } from './coinMesh.ts';
import { coinFragment, coinVertex, pitchFragment, pitchVertex } from './coinShaders.ts';
import { paintStadium } from './stadiumLight.ts';

/** How much of the pitch the camera sees from above. The photo is flatter, but then a coin on it would be a line. */
export const FLOOR_TILT = (20 * Math.PI) / 180;
/** Straight up from the pitch. */
export const FLOOR_NORMAL = new Vec3(0, Math.cos(FLOOR_TILT), Math.sin(FLOOR_TILT));

const FIELD_OF_VIEW = 28;
/**
 * Pixels drawn for each CSS pixel, on every screen. On a monitor it is more than it can show, and that
 * smooths the relief. Phones that have more do not need it: at that size nobody sees the difference.
 */
const RESOLUTION = 2;

/** The places the coin goes through. They follow the layout, so they change when the window does. */
export type Places = { hero: Vec3; top: Vec3; floor: Vec3 };

/**
 * The coin and the pitch that gets its shadow. It draws, and does not know why.
 *
 * One unit is the radius of the coin when it is close to the player.
 */
export class CoinScene {
  readonly places: Places = { hero: new Vec3(), top: new Vec3(), floor: new Vec3() };
  readonly coin = new Transform();
  private readonly _renderer: Renderer;
  private readonly _world = new Transform();
  private readonly _camera: Camera;
  private readonly _pitch: Mesh;
  private readonly _coinAxis = new Vec3();
  private readonly _coinHeight = { value: 0 };

  constructor(canvas: HTMLCanvasElement) {
    this._renderer = new Renderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true, dpr: RESOLUTION });
    const { gl } = this._renderer;
    gl.clearColor(0, 0, 0, 0);
    this._camera = new Camera(gl, { fov: FIELD_OF_VIEW, near: 0.1, far: 200 });
    this._pitch = new Mesh(gl, {
      geometry: new Plane(gl, { width: 16, height: 16 }),
      program: new Program(gl, {
        vertex: pitchVertex,
        fragment: pitchFragment,
        transparent: true,
        depthWrite: false,
        uniforms: {
          coinCenter: { value: this.coin.position },
          coinAxis: { value: this._coinAxis },
          coinHeight: this._coinHeight,
          coinHalfThickness: { value: HALF_THICKNESS },
          toLight: { value: new Vec3().copy(FLOOR_NORMAL).multiply(18).add(new Vec3(-4, 0, 3)).normalize() },
        },
      }),
    });
    this._pitch.rotation.x = FLOOR_TILT - Math.PI / 2;
    this._pitch.setParent(this._world);
    this.coin.setParent(this._world);
  }

  /** `reliefUrl` is the picture with the relief of both faces. */
  async load(reliefUrl: string): Promise<void> {
    const { gl } = this._renderer;
    const image = new Image();
    image.src = reliefUrl;
    await image.decode();
    const { R8, RED } = gl as WebGL2RenderingContext;
    const relief = new Texture(gl, { image, format: RED, internalFormat: R8, minFilter: gl.LINEAR_MIPMAP_LINEAR, anisotropy: 8 });
    const { position, normal, part, index } = buildCoin();
    const mesh = new Mesh(gl, {
      geometry: new Geometry(gl, {
        position: { size: 3, data: position }, normal: { size: 3, data: normal }, part: { size: 1, data: part }, index: { data: index },
      }),
      program: new Program(gl, {
        vertex: coinVertex,
        fragment: coinFragment,
        cullFace: false,
        uniforms: { relief: { value: relief }, stadium: { value: paintStadium(gl) } },
      }),
    });
    mesh.setParent(this.coin);
  }

  /**
   * Puts the scene where the layout says: the coin in the middle of `stage`, with that `radius`, and
   * the pitch at its bottom. Everything in CSS pixels, relative to the canvas.
   */
  resize(width: number, height: number, stage: { x: number; y: number; width: number; height: number }, radius: number): void {
    this._renderer.setSize(width, height);
    // OGL also writes the size as a style, and that would win over the layout from then on.
    this._renderer.gl.canvas.removeAttribute('style');
    const distance = height / 2 / Math.tan((FIELD_OF_VIEW * Math.PI) / 360) / radius;
    this._camera.perspective({ aspect: width / height });
    this._camera.position.z = distance;

    /** The point that is seen at that pixel when the coin looks `scale` times its size. */
    const place = (target: Vec3, x: number, y: number, scale: number) => target.set((x - width / 2) / radius / scale, (height / 2 - y) / radius / scale, distance * (1 - 1 / scale));
    const centerX = stage.x + stage.width / 2;
    place(this.places.hero, centerX, stage.y + stage.height / 2, 1);
    place(this.places.top, centerX, stage.y + radius * 0.75, 0.8);
    place(this.places.floor, centerX, stage.y + stage.height * 0.92, 0.72);
    this._pitch.position.copy(this.places.floor);
  }

  /** How high the coin is over the pitch. The higher, the softer and weaker its shadow. */
  set height(height: number) {
    this._coinHeight.value = height;
  }

  render(): void {
    this._coinAxis.set(0, 0, 1).applyQuaternion(this.coin.quaternion);
    this._renderer.render({ scene: this._world, camera: this._camera });
  }
}
