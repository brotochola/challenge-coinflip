import { Application, Graphics } from 'pixi.js';

const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;

const app = new Application();
await app.init({
  canvas,
  resizeTo: window,
  background: '#07141f',
  antialias: true,
  autoDensity: true,
  // Phones report up to 4x; above 2x the extra pixels cost GPU time and nobody sees them.
  resolution: Math.min(window.devicePixelRatio, 2),
  preference: 'webgl',
});

// Stand-in so there is something to look at. The real Coin class replaces it.
const coin = new Graphics().circle(0, 0, 90).fill('#e8b53a').stroke({ width: 10, color: '#a8761c' });
app.stage.addChild(coin);

let angle = 0;
app.ticker.add((ticker) => {
  angle += ticker.deltaMS * 0.004;
  coin.scale.y = Math.cos(angle);
  coin.position.set(app.screen.width / 2, app.screen.height / 2);
});
