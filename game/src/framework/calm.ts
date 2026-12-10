/**
 * Whether the player asked the system for less motion.
 *
 * Phones and Macs have a setting for that, and people use it because motion makes them sick. Windows
 * gives the same answer when its window effects are turned off, which is often done to make an old PC
 * faster and says nothing about games. So there it does not count.
 */
export const isCalm = window.matchMedia('(prefers-reduced-motion: reduce)').matches && !navigator.platform.startsWith('Win');
