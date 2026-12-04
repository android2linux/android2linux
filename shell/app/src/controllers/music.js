/**
 * @file Music's player: the library (the device store's album and track models, followed with
 * `liveRows`), the queue and one hidden <audio>. A track that cannot load leaves play() waiting
 * forever, so the audio's error stops the player.
 */
import { Controller } from "@lightstart/light/controller/class";
import { liveRows } from "@lightstart/light/model/binder";
import { computed, signal } from "@lightstart/light/signals";
import { backend, isNative } from "../lib/backend/index.js";
import { acceptState } from "../lib/backend/adapter.js";
import albumModel from "../models/album.js";
import trackModel from "../models/track.js";
import { randomIndex, stepIndex } from "../lib/music.js";

/** @import { MusicAlbum, MusicTrack } from "../../../contract.ts" */

/** @typedef {{ album: MusicAlbum, track: MusicTrack }} QueueEntry */

class Music extends Controller {
  /** @type {import("@lightstart/light/model/binder").LiveRows<Omit<MusicAlbum, "tracks">>} */
  albumRows = /** @type {import("@lightstart/light/model/binder").LiveRows<Omit<MusicAlbum, "tracks">>} */ (/** @type {unknown} */ (liveRows(this, albumModel, () => ({}))));
  /** @type {import("@lightstart/light/model/binder").LiveRows<MusicTrack & { album: string }>} */
  trackRows = /** @type {import("@lightstart/light/model/binder").LiveRows<MusicTrack & { album: string }>} */ (/** @type {unknown} */ (liveRows(this, trackModel, () => ({}))));
  /** Every album with its tracks in track order, as the backend lists them. @type {import("@lightstart/light/signals").Computed<MusicAlbum[]>} */
  albums = computed(() => this.albumRows.value.map((album) => ({
    ...album,
    tracks: this.trackRows.value.filter((entry) => entry.album === album.id).map(({ album: _album, ...entry }) => entry),
  })));
  /** @type {import("@lightstart/light/signals").Signal<Map<string, string>>} */
  covers = signal(/** @type {Map<string, string>} */ (new Map()));
  /** @type {import("@lightstart/light/signals").Signal<"now" | "collection">} */
  place = signal(/** @type {"now" | "collection"} */ ("now"));
  loading = signal(false);
  hasTrack = signal(false);
  title = signal("");
  artist = signal("");
  album = signal("");
  year = signal(0);
  cover = signal("");
  playing = signal(false);
  position = signal(0);
  duration = signal(0);
  shuffle = signal(false);
  repeat = signal(false);
  /** @type {import("@lightstart/light/signals").Computed<{ title: string, artist: string } | null>} */
  nowPlaying = computed(() => (this.playing.value && this.hasTrack.value ? { title: this.title.value, artist: this.artist.value } : null));

  /** @type {QueueEntry | null} */
  _current = null;
  /** @type {QueueEntry[]} */
  _queue = [];
  /** @type {number} */
  _index = -1;
  /** @type {HTMLAudioElement | null} */
  _audio = null;
  /** @type {Map<string, string>} */
  _trackUrls = new Map();

  constructor() {
    super("music");
  }

  connected() {
    if (typeof Audio === "undefined") return this.refresh();
    const audio = new Audio();
    audio.preload = "metadata";
    audio.hidden = true;
    this._audio = audio;
    const time = () => this._updateProgress();
    const metadata = () => this._updateDuration();
    const play = () => { this.playing.value = true; };
    const pause = () => { this.playing.value = false; };
    const ended = () => this._ended();
    const error = () => {
      this.playing.value = false;
      void this._log("warn", "music: could not play " + String(audio.error === null ? "" : audio.error.code + " " + audio.error.message));
    };
    audio.addEventListener("timeupdate", time);
    audio.addEventListener("loadedmetadata", metadata);
    audio.addEventListener("play", play);
    audio.addEventListener("pause", pause);
    audio.addEventListener("ended", ended);
    audio.addEventListener("error", error);
    this.$own(() => {
      audio.pause();
      audio.removeEventListener("timeupdate", time);
      audio.removeEventListener("loadedmetadata", metadata);
      audio.removeEventListener("play", play);
      audio.removeEventListener("pause", pause);
      audio.removeEventListener("ended", ended);
      audio.removeEventListener("error", error);
      audio.removeAttribute("src");
      this._audio = null;
    });
    return this.refresh();
  }

  /** @param {MusicAlbum} album @returns {string} */
  coverOf(album) {
    return this.covers.value.get(album.id) ?? "";
  }

  /**
   * Reads the library again. The demo in a tab then cues a song, paused part of the way in, so the
   * home and the lock show what playing looks like; a phone starts with none until one is played.
   * @returns {Promise<void>}
   */
  async refresh() {
    this.loading.value = true;
    try {
      acceptState("music", await backend().call.musicLibrary());
      await Promise.all([this.albumRows.refresh(), this.trackRows.refresh()]);
    } catch (error) {
      await this._log("warn", "music: " + String(error));
    }
    this.loading.value = false;
    const missing = this.albums.value.map((album) => album.id).filter((id) => !this.covers.value.has(id));
    if (missing.length > 0) await this._loadCovers(missing);
    this._checkCurrent();
    const first = this.albums.value[0];
    if (!isNative() && this._current === null && first !== undefined) this._cue(first, 0.38);
  }

  /**
   * A song shown as paused at `share` of its listed length, its audio left unloaded until played.
   * @param {MusicAlbum} album
   * @param {number} share
   */
  _cue(album, share) {
    if (!Array.isArray(album.tracks) || album.tracks.length === 0) return;
    this._queue = album.tracks.map((track) => ({ album, track }));
    this._index = 0;
    this._current = this._queue[0] ?? null;
    this._publish();
    const duration = this._current === null ? 0 : this._current.track.duration;
    this.duration.value = duration;
    this.position.value = duration * share;
    this.playing.value = false;
  }

  /** @param {string} albumId @param {boolean} [start] */
  selectAlbum(albumId, start = true) {
    const album = this.albums.value.find((entry) => entry.id === albumId);
    if (album === undefined || !Array.isArray(album.tracks) || album.tracks.length === 0) return;
    this._queue = album.tracks.map((track) => ({ album, track }));
    this._index = 0;
    this._current = this._queue[0] ?? null;
    this.place.value = "now";
    this._publish();
    if (start) {
      void this._playCurrent(true);
      return;
    }
    this.position.value = 0;
    this.duration.value = this._current === null ? 0 : this._current.track.duration;
    this.playing.value = false;
    const track = this._current === null ? null : this._current.track;
    if (track === null) return;
    void this._urlFor(track).then((url) => {
      const audio = this._audio;
      if (url.length > 0 && this._current !== null && this._current.track.id === track.id && audio !== null && audio.src !== url) {
        audio.src = url;
        audio.load();
      }
    });
  }

  async play() {
    if (this._current === null) {
      if (this.albums.value.length === 0) await this.refresh();
      const first = this.albums.value[0];
      if (first !== undefined) this.selectAlbum(first.id, true);
      return;
    }
    await this._playCurrent(true);
  }

  pause() {
    const audio = this._audio;
    if (audio === null) {
      this.playing.value = false;
      return;
    }
    audio.pause();
  }

  async toggle() {
    const audio = this._audio;
    if (this._current === null) {
      await this.play();
      return;
    }
    if (audio !== null && !audio.paused) {
      this.pause();
      return;
    }
    await this.play();
  }

  next() {
    this._step(1);
  }

  previous() {
    this._step(-1);
  }

  toggleShuffle() {
    this.shuffle.value = !this.shuffle.value;
  }

  toggleRepeat() {
    this.repeat.value = !this.repeat.value;
  }

  /** @param {number} ratio */
  seek(ratio) {
    const audio = this._audio;
    if (audio === null) return;
    const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : this.duration.value;
    if (duration <= 0) return;
    const clamped = Math.max(0, Math.min(1, ratio));
    audio.currentTime = clamped * duration;
    this._updateProgress();
  }

  /** @param {"now" | "collection"} id */
  setPlace(id) {
    this.place.value = id;
  }

  /** @returns {boolean} */
  back() {
    if (this.place.value === "now") return false;
    this.place.value = "now";
    return true;
  }

  _publish() {
    const entry = this._current;
    if (entry === null) {
      this.hasTrack.value = false;
      this.title.value = "";
      this.artist.value = "";
      this.album.value = "";
      this.year.value = 0;
      this.cover.value = "";
      return;
    }
    this.hasTrack.value = true;
    this.title.value = entry.track.title;
    this.artist.value = entry.album.artist;
    this.album.value = entry.album.name;
    this.year.value = entry.album.year;
    this.cover.value = this.coverOf(entry.album);
  }

  _clear() {
    this._current = null;
    this._queue = [];
    this._index = -1;
    const audio = this._audio;
    if (audio !== null) {
      audio.pause();
      audio.removeAttribute("src");
    }
    this.position.value = 0;
    this.duration.value = 0;
    this.playing.value = false;
    this._publish();
  }

  _checkCurrent() {
    const entry = this._current;
    if (entry === null) return;
    const album = this.albums.value.find((candidate) => candidate.id === entry.album.id);
    const track = album === undefined ? undefined : album.tracks.find((candidate) => candidate.id === entry.track.id);
    if (album === undefined || track === undefined) {
      this._clear();
      return;
    }
    this._current = { album, track };
    this._publish();
  }

  /** @param {string[]} ids @returns {Promise<void>} */
  async _loadCovers(ids) {
    try {
      const list = await backend().call.musicCovers(ids);
      if (!Array.isArray(list)) return;
      const next = new Map(this.covers.value);
      for (const entry of list) {
        if (entry === null || typeof entry !== "object") continue;
        if (typeof entry.albumId !== "string" || typeof entry.data !== "string") continue;
        next.set(entry.albumId, entry.data);
      }
      this.covers.value = next;
      if (this._current !== null) this.cover.value = this.coverOf(this._current.album);
    } catch (error) {
      await this._log("warn", "music: " + String(error));
    }
  }

  /** @param {MusicTrack} track @returns {Promise<string>} */
  async _urlFor(track) {
    const known = this._trackUrls.get(track.id);
    if (known !== undefined) return known;
    try {
      const url = isNative() ? await this._blobFor(track.id) : await backend().call.musicStream(track.id);
      if (typeof url === "string" && url.length > 0) {
        this._remember(track.id, url);
        return url;
      }
    } catch (error) {
      await this._log("warn", "music: " + String(error));
    }
    return "";
  }

  /**
   * On carlOS the page is an installed app, which may not load media from an http: address (the
   * backend's loopback included): the track's bytes come over the bridge and play from a blob: URL.
   * @param {string} trackId
   * @returns {Promise<string>}
   */
  async _blobFor(trackId) {
    const answer = await backend().call.musicTrack(trackId);
    if (answer === null || typeof answer !== "object" || typeof answer.data !== "string" || answer.data.length === 0) return "";
    const decode = /** @type {{ fromBase64?: (text: string) => Uint8Array }} */ (/** @type {unknown} */ (Uint8Array)).fromBase64;
    let bytes;
    if (typeof decode === "function") bytes = decode(answer.data);
    else {
      const binary = atob(answer.data);
      bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    }
    return URL.createObjectURL(new Blob([/** @type {BlobPart} */ (bytes)], { type: answer.type.length > 0 ? answer.type : "audio/ogg" }));
  }

  /**
   * Keeps a few tracks' URLs; an older blob: one is let go, its file with it (a track is megabytes).
   * @param {string} trackId
   * @param {string} url
   */
  _remember(trackId, url) {
    this._trackUrls.set(trackId, url);
    const playing = this._current === null ? "" : this._current.track.id;
    for (const [id, old] of this._trackUrls) {
      if (this._trackUrls.size <= 3) break;
      if (id === playing || id === trackId) continue;
      this._trackUrls.delete(id);
      if (old.startsWith("blob:")) URL.revokeObjectURL(old);
    }
  }

  /** @param {boolean} fromPress @returns {Promise<void>} */
  async _playCurrent(fromPress) {
    const entry = this._current;
    if (entry === null) return;
    const audio = this._audio;
    if (audio === null) return;
    const url = await this._urlFor(entry.track);
    if (url.length === 0) return;
    if (audio.src !== url) {
      audio.src = url;
      audio.load();
    }
    this._publish();
    this.playing.value = true;
    if (fromPress && typeof window !== "undefined")
      window.dispatchEvent(new CustomEvent("carlos:play", { detail: { at: performance.now() } }));

    try {
      await audio.play();
    } catch (error) {
      this.playing.value = false;
      await this._log("warn", "music: " + String(error));
    }
    this._updateProgress();
  }

  /** @param {number} delta */
  _step(delta) {
    if (this._queue.length === 0 || this._current === null) return;
    const next = this.shuffle.value && this._queue.length > 1 ? randomIndex(this._index, this._queue.length) : stepIndex(this._index, this._queue.length, delta);
    if (next < 0) return;
    this._index = next;
    this._current = this._queue[next] ?? null;
    this._publish();
    void this._playCurrent(false);
  }

  _updateProgress() {
    const audio = this._audio;
    const entry = this._current;
    if (audio === null || entry === null) return;
    const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : entry.track.duration;
    this.duration.value = Number.isFinite(duration) && duration > 0 ? duration : 0;
    this.position.value = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
  }

  _updateDuration() {
    const audio = this._audio;
    const entry = this._current;
    if (audio === null || entry === null) return;
    this.duration.value = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : entry.track.duration;
  }

  _ended() {
    if (this._current === null) return;
    const last = this._index >= this._queue.length - 1;
    if (this.repeat.value || !last) {
      this._step(1);
      return;
    }
    const audio = this._audio;
    if (audio !== null) audio.currentTime = 0;
    this.position.value = 0;
    this.playing.value = false;
  }

  /** @param {string} level @param {string} text @returns {Promise<void>} */
  async _log(level, text) {
    try {
      await backend().log(level, text);
    } catch {

    }
  }
}

export default new Music();
