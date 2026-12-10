/**
 * Eight random hex characters, to name things (requests, guests). Never for anything about a round.
 *
 * crypto.randomUUID() would be shorter, but browsers only offer it over HTTPS, and a phone opens the
 * development build over plain HTTP.
 */
export function randomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
