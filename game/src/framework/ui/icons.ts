/** The icons of the buttons with no text. */

const icon = (shapes: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${shapes}</svg>`;

export const turboIcon = icon('<path d="M13 2 4 14h6l-1 8 9-12h-6z" />');

/** A speaker with waves when it is on, and a cross when it is off. */
export const soundIcon = icon(`
  <path d="M3 9v6h4l5 4.5v-15L7 9z" />
  <path class="when-on" d="M15 8.5a5 5 0 0 1 0 7M17.5 5.5a9 9 0 0 1 0 13" />
  <path class="when-off" d="m16 9.5 5 5m0-5-5 5" />`);
