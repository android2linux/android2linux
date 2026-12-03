/**
 * @file What a lock screen may know of the music (design/mobile LockMustacheMusic): the song while
 * one is loaded, playing or paused, unless Settings keeps music off the lock. The position comes with
 * the moment it was read, so a lock counts the time left on its own clock; carlOS sends it again only
 * when something a clock cannot know changes (another song, play or pause, a seek).
 */

/**
 * @typedef {{ title: string, artist: string, playing: boolean, position: number, duration: number, at: number }} LockMusic
 * @typedef {{ hasTrack: boolean, title: string, artist: string, playing: boolean, position: number, duration: number }} MusicState
 */

/** How far, in seconds, the position may drift from what the clock says before it counts as a seek. */
export const SEEK_SLACK = 2;

/**
 * @param {MusicState} state
 * @param {boolean} allowed Settings' "What's playing"
 * @param {number} now ms since the epoch
 * @returns {LockMusic | null}
 */
export const lockMusic = (state, allowed, now) => {
  if (!allowed || !state.hasTrack || state.title.length === 0) return null;
  const duration = Number.isFinite(state.duration) && state.duration > 0 ? state.duration : 0;
  const position = Number.isFinite(state.position) ? Math.min(Math.max(0, state.position), duration > 0 ? duration : Number.POSITIVE_INFINITY) : 0;
  return { title: state.title, artist: state.artist, playing: state.playing, position, duration, at: now };
};

/**
 * Where a song would be by `now` if it went on playing from what was last sent.
 * @param {LockMusic} sent
 * @param {number} now
 * @returns {number} seconds
 */
export const expectedPosition = (sent, now) => (sent.playing ? sent.position + (now - sent.at) / 1000 : sent.position);

/**
 * Whether a lock must be told again: something a clock cannot follow changed.
 * @param {LockMusic | null} sent
 * @param {LockMusic | null} next
 * @returns {boolean}
 */
export const musicChanged = (sent, next) => {
  if (sent === null || next === null) return sent !== next;
  if (sent.title !== next.title || sent.artist !== next.artist || sent.playing !== next.playing || sent.duration !== next.duration) return true;
  return Math.abs(expectedPosition(sent, next.at) - next.position) > SEEK_SLACK;
};

/**
 * The time left, as the lock writes it: "-2:41".
 * @param {number} position seconds
 * @param {number} duration seconds
 * @returns {string}
 */
export const timeLeft = (position, duration) => {
  const left = Math.max(0, Math.round(duration - position));
  return "-" + String(Math.floor(left / 60)) + ":" + String(left % 60).padStart(2, "0");
};
