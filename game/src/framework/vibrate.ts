/** A tap of the phone in the player's hand, from 0 to 1. Only Android has it: on an iPhone nothing happens. */
export function vibrate(strength: number): void {
  // Before the first tap the browser refuses, and complains in the console.
  if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(Math.round(22 * strength));
}
