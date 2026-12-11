import type { SoundFiles } from '../framework/audio/SoundPlayer.ts';
import alert from './sounds/alert.m4a';
import chant from './sounds/chant.m4a';
import click from './sounds/click.m4a';
import countEnd from './sounds/count-end.m4a';
import count from './sounds/count.m4a';
import crowd from './sounds/crowd.m4a';
import flick1 from './sounds/flick-1.m4a';
import flick2 from './sounds/flick-2.m4a';
import flick3 from './sounds/flick-3.m4a';
import goal1 from './sounds/goal-1.m4a';
import goal2 from './sounds/goal-2.m4a';
import goal3 from './sounds/goal-3.m4a';
import land1 from './sounds/land-1.m4a';
import land2 from './sounds/land-2.m4a';
import land3 from './sounds/land-3.m4a';
import miss1 from './sounds/miss-1.m4a';
import miss2 from './sounds/miss-2.m4a';
import tension from './sounds/tension.m4a';
import toggleOff from './sounds/toggle-off.m4a';
import toggleOn from './sounds/toggle-on.m4a';

/**
 * A football ground: the crowd is always there, low and without its highs, holds its breath while the
 * coin flies, shouts a goal when the player wins and groans at a near miss when they lose. After a few
 * wins in a row it sings. They are real recordings; where each one comes from is in the README.
 *
 * In the order they are asked for: what every throw needs first, the crowd's layers after.
 */
export const coinSounds = {
  flick: [flick1, flick2, flick3],
  land: [land1, land2, land3],
  crowd,
  goal: [goal1, goal2, goal3],
  miss: [miss1, miss2],
  count,
  countEnd,
  click,
  tension,
  chant,
  toggleOn,
  toggleOff,
  alert,
} satisfies SoundFiles;
