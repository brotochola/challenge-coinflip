import type { GameTexts } from '../framework/GameTexts.ts';
import { formatMultiplier } from '../framework/ui/format.ts';

type CoinTexts = {
  /** What the player picks, for screen readers. */
  side: string;
  heads: string;
  tails: string;
};

export const texts: GameTexts & CoinTexts = {
  side: 'Side',
  heads: 'Heads',
  tails: 'Tails',
  balance: 'Balance',
  bet: 'Bet',
  multiplier: 'Pays',
  potentialWin: 'To win',
  hint: 'Pick a side and tap Flip',
  play: 'Flip',
  playing: 'Flipping…',
  balanceTooLow: 'Balance too low',
  refill: 'Get play money',
  won: 'You won!',
  lost: 'Better luck next time',
  turbo: 'Turbo: faster flips',
  sound: 'Sound',
  auto: {
    button: 'Auto',
    title: 'Autoplay',
    rounds: 'Flips',
    endless: '∞',
    lossLimit: 'Stop if I lose',
    noLimit: 'No limit',
    start: 'Start',
    cancel: 'Cancel',
    stop: (played, rounds) => `Stop · ${played}${rounds === null ? '' : `/${rounds}`}`,
    stopped: {
      finished: 'Autoplay finished',
      lossLimit: 'Autoplay stopped: one more flip could pass your loss limit',
      balance: 'Autoplay stopped: your balance does not cover the bet',
      multiplier: 'Autoplay stopped: the multiplier changed',
      connection: 'Autoplay stopped: the connection dropped',
      hidden: 'Autoplay stopped while the game was out of sight',
    },
  },
  connecting: 'Connecting…',
  reconnecting: 'Reconnecting…',
  finishingLastRound: 'Finishing your last flip',
  slow: 'Waiting for the server…',
  // Not "you were not charged": at this point nobody knows.
  verySlow: 'The connection is slow. We will check your bet as soon as we are back.',
  multiplierApplied: (applied, quoted) => `This flip pays ${formatMultiplier(applied)}, not ${formatMultiplier(quoted)}: it changed before your bet`,
  history: { title: 'Your flips', note: 'On this phone', payout: 'Won', close: 'Close' },
  alerts: {
    notPlaced: {
      title: 'Bet not placed',
      text: 'We could not place your bet. You were not charged.',
      retry: 'Try again',
      close: 'Close',
    },
    multiplierChanged: (from, to) => ({
      title: 'New multiplier',
      text: `It was ${formatMultiplier(from)} and now it is ${formatMultiplier(to)}. Your bet has not been placed.`,
      accept: `Flip at ${formatMultiplier(to)}`,
      decline: 'Not now',
    }),
    replaced: {
      title: 'Playing somewhere else',
      text: 'The game is open in another tab or device. Only one can play at a time.',
      takeOver: 'Play here',
    },
    notEnoughBalance: { title: 'Not enough balance', text: 'Your balance does not cover this bet. Choose a smaller one.', close: 'OK' },
    betNotAllowed: { title: 'Bet not allowed', text: 'The server did not accept this bet. Choose another amount.', close: 'OK' },
    sessionLost: { title: 'Your session expired', text: 'We started a new one. The balance on screen is the current one.', close: 'OK' },
    notLoaded: { title: 'The game could not load', text: 'Check your connection and try again.', close: 'Reload' },
    rejected: { title: 'Game not available', text: 'The server does not recognize this game or this player.', close: 'Reload' },
  },
};
