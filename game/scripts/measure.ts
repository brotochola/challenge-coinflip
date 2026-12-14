/**
 * Measures the load of a built game the way PERFORMANCE.md describes: a phone-sized Chrome on the network
 * of the brief, with an empty cache, from opening the page to a Flip button that works.
 *
 *   pnpm build:game && pnpm measure                 game/dist, 6 cold loads
 *   pnpm measure --vs <dir>                         against another build, taking turns
 *   pnpm measure --loads 8 --cpu 4                  more loads, a processor 4 times slower
 *   pnpm measure --url <address>                    a deployed game: its files slowed down by Chrome, its
 *                                                   socket over the real internet to the real server
 *   CHROME=<path to chrome> pnpm measure            another Chrome
 *
 * Chrome slows down the files but not the WebSocket, so a relay in front of the mock server adds the same
 * 150 ms to every trip of the socket, the opening included. The server runs with its faults off.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { preview } from 'vite';
import { loadFixture } from '../../src/config.ts';
import { makeLog } from '../../src/log.ts';
import { startServer } from '../../src/server.ts';

const NETWORK = { latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 };
const SCREEN = { width: 390, height: 844, deviceScaleFactor: 2, mobile: true };
const CHROME = process.env['CHROME'] ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';

/** paint: anything at all, the loading bar. text: the first text or picture, which waits for the font or the stadium. */
type Load = { paint: number; text: number; flip: number; kb: number; files: number };

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Half of the 150 ms each way, in the same order the bytes came. */
function startRelay(target: number): Promise<number> {
  const half = NETWORK.latency / 2;
  const relay = net.createServer((near) => {
    const far = net.connect(target, '127.0.0.1');
    near.setNoDelay(true);
    far.setNoDelay(true);
    near.on('data', (data) => setTimeout(() => far.write(data), half));
    far.on('data', (data) => setTimeout(() => near.write(data), half));
    near.on('close', () => far.destroy());
    far.on('close', () => near.destroy());
    near.on('error', () => far.destroy());
    far.on('error', () => near.destroy());
  });
  return new Promise((resolve) => relay.listen(0, '127.0.0.1', () => resolve((relay.address() as net.AddressInfo).port)));
}

/** One cold load in a new Chrome with an empty profile. */
async function load(url: string, cpu: number): Promise<Load> {
  const profile = mkdtempSync(join(tmpdir(), 'coinflip-measure-'));
  const port = 9300 + Math.floor(Math.random() * 500);
  const chrome = spawn(CHROME, ['--headless=new', '--mute-audio', '--no-first-run', '--no-default-browser-check', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
  try {
    let pages: { type: string; webSocketDebuggerUrl: string }[] = [];
    for (let tries = 0; tries < 100 && !pages.some((page) => page.type === 'page'); tries += 1) {
      await wait(100);
      pages = await fetch(`http://127.0.0.1:${port}/json/list`).then((reply) => reply.json() as Promise<typeof pages>, () => []);
    }
    const socket = new WebSocket(pages.find((page) => page.type === 'page')!.webSocketDebuggerUrl);
    await new Promise((resolve) => { socket.onopen = resolve; });
    let next = 0;
    const waiting = new Map<number, (result: Record<string, unknown>) => void>();
    const problems: string[] = [];
    socket.onmessage = (event) => {
      const message = JSON.parse(String(event.data)) as { id?: number; result?: Record<string, unknown>; method?: string; params?: { exceptionDetails?: { text: string; exception?: { description?: string } } } };
      if (message.id !== undefined) waiting.get(message.id)?.(message.result ?? {});
      const thrown = message.method === 'Runtime.exceptionThrown' ? message.params?.exceptionDetails : undefined;
      if (thrown !== undefined) problems.push(thrown.exception?.description ?? thrown.text);
    };
    const send = (method: string, params: object = {}) => new Promise<Record<string, unknown>>((resolve) => {
      next += 1;
      waiting.set(next, resolve);
      socket.send(JSON.stringify({ id: next, method, params }));
    });
    const evaluate = async <T>(expression: string): Promise<T> => ((await send('Runtime.evaluate', { expression, returnByValue: true }))['result'] as { value: T }).value;

    await send('Runtime.enable');
    await send('Page.enable');
    await send('Network.enable');
    await send('Network.setCacheDisabled', { cacheDisabled: true });
    await send('Network.emulateNetworkConditions', { offline: false, ...NETWORK });
    await send('Emulation.setCPUThrottlingRate', { rate: cpu });
    await send('Emulation.setDeviceMetricsOverride', SCREEN);
    await send('Page.addScriptToEvaluateOnNewDocument', {
      // Not requestAnimationFrame: a headless page may not paint frames at all.
      source: `new MutationObserver((_, watch) => { const flip = document.querySelector('.main-button'); if (flip && !flip.disabled) { window.__flip = performance.now(); watch.disconnect(); } })
        .observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['disabled'] });`,
    });
    await send('Page.navigate', { url });
    const limit = Date.now() + 30_000;
    while (!(await evaluate<boolean>('window.__flip !== undefined'))) {
      if (Date.now() > limit) throw new Error(`the Flip button never worked: ${await evaluate<string>("(document.querySelector('.main-button')?.outerHTML ?? 'no button') + ' ' + document.visibilityState + ' ' + typeof window.__flip")} ${problems.join(' | ')}`);
      await wait(50);
    }
    return await evaluate<Load>(`(() => {
      const page = performance.getEntriesByType('navigation')[0], files = performance.getEntriesByType('resource');
      return { flip: window.__flip, paint: performance.getEntriesByName('first-paint')[0].startTime, text: performance.getEntriesByName('first-contentful-paint')[0].startTime,
        kb: (page.transferSize + files.reduce((sum, file) => sum + file.transferSize, 0)) / 1024, files: files.length + 1 };
    })()`);
  } finally {
    chrome.kill();
    await wait(300);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  }
}

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
};

const seconds = (ms: number) => (ms / 1000).toFixed(2);
const report = (name: string, loads: Load[]) => console.log(
  `${name}: first paint ${seconds(median(loads.map((l) => l.paint)))} s, first text ${seconds(median(loads.map((l) => l.text)))} s, first flip possible ${seconds(median(loads.map((l) => l.flip)))} s`
  + ` (each load: ${loads.map((l) => seconds(l.flip)).join(', ')}), ${Math.round(loads[0]!.kb)} KB in ${loads[0]!.files} files`);

const { values: options } = parseArgs({ options: { dist: { type: 'string', default: 'game/dist' }, vs: { type: 'string' }, loads: { type: 'string', default: '6' }, cpu: { type: 'string', default: '1' }, url: { type: 'string' } } });
if (!existsSync(CHROME)) throw new Error(`No Chrome at ${CHROME}. Set CHROME to its path.`);

if (options.url !== undefined) {
  const loads: Load[] = [];
  for (let round = 0; round < Number(options.loads); round += 1) {
    loads.push(await load(`${options.url}?userId=measure-${Date.now()}-${round}`, Number(options.cpu)));
  }
  report(options.url, loads);
  process.exit(0);
}

const fixture = loadFixture('fixtures/default.json');
const server = await startServer({ fixture, seed: fixture.seed, faults: false, port: 0, log: makeLog(() => {}) });
const relay = await startRelay(server.port);
const builds = [options.dist, ...(options.vs === undefined ? [] : [options.vs])];
const sites = await Promise.all(builds.map((outDir, index) => preview({
  root: 'game', configFile: false, logLevel: 'error', build: { outDir: resolve(outDir) },
  preview: { port: 5320 + index, proxy: { '/games': { target: `ws://127.0.0.1:${relay}`, ws: true } } },
})));
const results: Load[][] = builds.map(() => []);
for (let round = 0; round < Number(options.loads); round += 1) {
  // Taking turns, and starting with each one half of the time.
  const order = builds.map((_, index) => index);
  if (round % 2 === 1) order.reverse();
  for (const index of order) {
    results[index]!.push(await load(`${sites[index]!.resolvedUrls!.local[0]}?userId=measure-${round}-${index}`, Number(options.cpu)));
  }
}
builds.forEach((build, index) => report(build, results[index]!));
await Promise.all(sites.map((site) => site.close()));
process.exit(0);
