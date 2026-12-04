/**
 * @file Music's one hidden <audio>, kept by the page for as long as the shell runs (carlos-root
 * attaches it), so a song plays on with Music's window closed: its events go to the music
 * controller, and a press of play is announced as `carlos:play` for the screen-capture tools
 * (shell/tools/capture.ts).
 */

/**
 * @param {import("../controllers/music.js").default} music
 * @returns {() => void} the teardown
 */
export const attachAudio = (music) => {
  const audio = new Audio();
  audio.preload = "metadata";
  audio.hidden = true;
  const time = () => music.audioTime();
  const metadata = () => music.audioMetadata();
  const play = () => music.audioPlaying(true);
  const pause = () => music.audioPlaying(false);
  const ended = () => music.audioEnded();
  const error = () => music.audioFailed(audio.error === null ? "" : audio.error.code + " " + audio.error.message);
  audio.addEventListener("timeupdate", time);
  audio.addEventListener("loadedmetadata", metadata);
  audio.addEventListener("play", play);
  audio.addEventListener("pause", pause);
  audio.addEventListener("ended", ended);
  audio.addEventListener("error", error);
  const pressed = music.pressedPlay.on((at) => window.dispatchEvent(new CustomEvent("carlos:play", { detail: { at } })));
  music.useAudio(audio);
  return () => {
    pressed();
    music.useAudio(null);
    audio.removeEventListener("timeupdate", time);
    audio.removeEventListener("loadedmetadata", metadata);
    audio.removeEventListener("play", play);
    audio.removeEventListener("pause", pause);
    audio.removeEventListener("ended", ended);
    audio.removeEventListener("error", error);
  };
};
