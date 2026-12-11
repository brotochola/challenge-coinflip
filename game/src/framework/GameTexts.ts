import type { AutoStop } from './round/AutoPlay.ts';
import type { AutoTexts } from './ui/AutoDialog.ts';

type Notice = { title: string; text: string; close: string };

/** Every text the framework shows. Each game provides its own, so translating one is changing one file. */
export type GameTexts = {
  balance: string;
  bet: string;
  multiplier: string;
  potentialWin: string;
  /** Shown until the first bet of the visit. */
  hint: string;
  play: string;
  playing: string;
  balanceTooLow: string;
  /** On the main button, when the balance does not cover any bet. */
  refill: string;
  won: string;
  lost: string;
  turbo: string;
  sound: string;
  /** Autoplay: its button, its dialog, the main button while it runs, and why it stopped. */
  auto: AutoTexts & {
    button: string;
    stop(played: number, rounds: number | null): string;
    stopped: Record<Exclude<AutoStop, 'player' | 'told'>, string>;
  };
  /** On the loading screen, when the server does not answer at the first try. */
  connecting: string;
  reconnecting: string;
  finishingLastRound: string;
  slow: string;
  verySlow: string;
  multiplierApplied(applied: number, quoted: number): string;
  /** The strip of the last results, and the list behind it. Its columns use `bet` and `multiplier` too. */
  history: { title: string; note: string; payout: string; close: string };
  alerts: {
    notPlaced: { title: string; text: string; retry: string; close: string };
    multiplierChanged(from: number, to: number): { title: string; text: string; accept: string; decline: string };
    replaced: { title: string; text: string; takeOver: string };
    notEnoughBalance: Notice;
    betNotAllowed: Notice;
    sessionLost: Notice;
    rejected: Notice;
    notLoaded: Notice;
  };
};
