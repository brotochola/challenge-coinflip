import { Camera, Geometry, Mesh, Plane, Program, Renderer, Texture, Transform, Vec3 } from 'ogl';
import { buildCoin, HALF_THICKNESS } from './coinMesh.ts';
import { PITCH_TILT, PITCH_UP } from './coinMotion.ts';
import type { Pose } from './coinMotion.ts';
import { coinFragment, coinVertex, pitchFragment, pitchVertex } from './coinShaders.ts';
import { FIELD_OF_VIEW } from './coinView.ts';
import type { CoinView, Framing } from './coinView.ts';
import { paintStadium } from './stadiumLight.ts';

/**
 * Pixels drawn for each CSS pixel, on every screen. On a monitor it is more than it can show, and that
 * smooths the relief. Phones that have more do not need it: at that size nobody sees the difference.
 */
const RESOLUTION = 2;

const CONTEXT = { alpha: true, antialias: true, premultipliedAlpha: true };

/** The coin and the pitch that gets its shadow, with WebGL. It draws, and does not know why. */
export class CoinScene implements CoinView {
  readonly root: HTMLCanvasElement;
  private readonly _reliefUrl: string;
  private readonly _coin = new Transform();
  private readonly _renderer: Renderer;
  private readonly _world = new Transform();
  private readonly _camera: Camera;
  private readonly _pitch: Mesh;
  private readonly _coinAxis = new Vec3();
  private readonly _coinHeight = { value: 0 };
  private _climb = 0;

  /** OGL would go on with an older version of WebGL, and the shaders would fail one by one. */
  static canDrawOn(canvas: HTMLCanvasElement): boolean {
    return canvas.getContext('webgl2', CONTEXT) !== null;
  }

  /** `reliefUrl` is the picture with the relief of both faces. */
  constructor(canvas: HTMLCanvasElement, reliefUrl: string) {
    this.root = canvas;
    this._reliefUrl = reliefUrl;
    this._renderer = new Renderer({ canvas, ...CONTEXT, dpr: RESOLUTION });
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

  async load(): Promise<void> {
    const { gl } = this._renderer;
    const image = new Image();
    image.src = this._reliefUrl;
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

  layout({ width, height, distance, climb }: Framing, pitch: Vec3): void {
    this._renderer.setSize(width, height);
    this._leaveSizeToCss();
    this._camera.perspective({ aspect: width / height });
    this._camera.position.z = distance;
    this._climb = climb;
    this._pitch.position.copy(pitch);
  }

  /** OGL writes the size as a style every time it sets it, and that would win over the layout from then on. */
  private _leaveSizeToCss(): void {
    this._renderer.gl.canvas.removeAttribute('style');
  }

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
