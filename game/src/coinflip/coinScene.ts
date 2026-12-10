import { Camera, Geometry, Mesh, Plane, Program, Renderer, Texture, Transform, Vec3 } from 'ogl';
import { buildCoin, HALF_THICKNESS } from './coinMesh.ts';
import { PITCH_TILT, PITCH_UP } from './coinMotion.ts';
import type { Places, Pose } from './coinMotion.ts';
import { coinFragment, coinVertex, pitchFragment, pitchVertex } from './coinShaders.ts';
import { paintStadium } from './stadiumLight.ts';

const FIELD_OF_VIEW = 28;
/**
 * Pixels drawn for each CSS pixel, on every screen. On a monitor it is more than it can show, and that
 * smooths the relief. Phones that have more do not need it: at that size nobody sees the difference.
 */
const RESOLUTION = 2;

/** How big the coin looks in each place, next to its size in front of the player. */
const TOP_SCALE = 0.8;
const PITCH_SCALE = 0.72;

type Area = { x: number; y: number; width: number; height: number };

/**
 * The coin and the pitch that gets its shadow. It draws, and does not know why.
 *
 * One unit is the radius of the coin when it is close to the player.
 */
export class CoinScene {
  private readonly _coin = new Transform();
  private readonly _renderer: Renderer;
  private readonly _world = new Transform();
  private readonly _camera: Camera;
  private readonly _pitch: Mesh;
  private readonly _coinAxis = new Vec3();
  private readonly _coinHeight = { value: 0 };
  private _climb = 0;

  constructor(canvas: HTMLCanvasElement) {
    this._renderer = new Renderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true, dpr: RESOLUTION });
    this._leaveSizeToCss();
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
          coinCenter: { value: this._coin.position },
          coinAxis: { value: this._coinAxis },
          coinHeight: this._coinHeight,
          coinHalfThickness: { value: HALF_THICKNESS },
          toLight: { value: new Vec3().copy(PITCH_UP).multiply(18).add(new Vec3(-4, 0, 3)).normalize() },
        },
      }),
    });
    this._pitch.rotation.x = PITCH_TILT - Math.PI / 2;
    this._pitch.setParent(this._world);
    this._coin.setParent(this._world);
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
    mesh.setParent(this._coin);
  }

  resize(width: number, height: number): void {
    this._renderer.setSize(width, height);
    this._leaveSizeToCss();
  }

  /**
   * Works out the places of the flip for a layout: the coin in the middle of `stage` with that
   * `radius`, and the pitch `landing` pixels down. When the camera is at the top with the coin, the pitch has gone
   * `climb` down. Everything in CSS pixels, relative to the canvas.
   */
  place(places: Places, stage: Area, radius: number, landing: number, climb: number): void {
    const { width, height } = this._renderer;
    const distance = height / 2 / Math.tan((FIELD_OF_VIEW * Math.PI) / 360) / radius;
    this._camera.perspective({ aspect: width / height });
    this._camera.position.z = distance;

    /** The point that is seen at that height of the stage when the coin looks `scale` times its size. */
    const centerX = stage.x + stage.width / 2;
    const at = (y: number, scale: number): [number, number, number] =>
      [(centerX - width / 2) / radius / scale, (height / 2 - y) / radius / scale, distance * (1 - 1 / scale)];
    places.hero.set(...at(stage.y + stage.height / 2, 1));
    places.top.set(...at(stage.y + stage.height * 0.3, TOP_SCALE));
    places.pitch.set(...at(landing, PITCH_SCALE));
    this._climb = climb / radius / PITCH_SCALE;
    places.top.y += this._climb;
    this._pitch.position.copy(places.pitch);
  }

  /** OGL writes the size as a style every time it sets it, and that would win over the layout from then on. */
  private _leaveSizeToCss(): void {
    this._renderer.gl.canvas.removeAttribute('style');
  }

  /** `camera` is how far up it is, from 0 to 1. */
  draw({ position, quaternion }: Pose, camera: number): void {
    this._camera.position.y = camera * this._climb;
    this._coin.position.copy(position);
    this._coin.quaternion.copy(quaternion);
    this._coinAxis.set(0, 0, 1).applyQuaternion(quaternion);
    // The higher the coin, the softer and weaker its shadow.
    this._coinHeight.value = new Vec3().copy(position).sub(this._pitch.position).dot(PITCH_UP);
    this._renderer.render({ scene: this._world, camera: this._camera });
  }
}
