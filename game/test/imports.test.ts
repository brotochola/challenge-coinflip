import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { test } from 'node:test';

/**
 * The borders between the parts of the code. They are what makes a second game cheap, and nothing in the
 * language protects them: one import in the wrong direction would break them, and it would still work.
 */

const SOURCE = join(import.meta.dirname, '../src');

const files = readdirSync(SOURCE, { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.ts') && !file.endsWith('.d.ts'))
  .map((file) => file.replaceAll('\\', '/'));

const read = (file: string) => readFileSync(join(SOURCE, file), 'utf8');

/** What a file uses when it runs. `import type` leaves no trace there, so it does not count. */
function importsOf(file: string): string[] {
  const found = [...read(file).matchAll(/^(?:import|export) (?!type )(?:[^;']* from )?'([^']+)'/gm)].map((match) => match[1]!);
  return found.map((path) => (path.startsWith('.') ? relative(SOURCE, resolve(SOURCE, dirname(file), path)).replaceAll('\\', '/') : path));
}

function check(folder: string, isForbidden: (path: string) => boolean): void {
  const inside = files.filter((file) => file.startsWith(folder));
  assert.ok(inside.length > 0, `there is nothing in ${folder}`);
  for (const file of inside) {
    for (const path of importsOf(file)) assert.ok(!isForbidden(path), `${file} must not import ${path}`);
  }
}

test('the framework knows nothing about any game', () => {
  check('framework/', (path) => !path.startsWith('framework/'));
});

test('the connection and the round know nothing about the screen', () => {
  for (const folder of ['framework/net/', 'framework/round/']) {
    check(folder, (path) => !/^framework\/(net|round|[^/]+\.ts)/.test(path) || path === 'framework/Game.ts');
    for (const file of files.filter((name) => name.startsWith(folder))) {
      assert.doesNotMatch(read(file), /\b(document|window|HTMLElement)\b[.;)]/, `${file} touches the page`);
    }
  }
});

test('what is on the screen never talks to the server', () => {
  check('framework/ui/', (path) => /^framework\/(net|round)\//.test(path));
  check('framework/audio/', (path) => /^framework\/(net|round|ui)\//.test(path));
  for (const file of ['Coin.ts', 'SidePicker.ts', 'coinScene.ts', 'CssCoin.ts', 'coinView.ts', 'coinMotion.ts', 'coinSounds.ts']) {
    check(`coinflip/${file}`, (path) => /^framework\/(net|round)\//.test(path));
  }
});
