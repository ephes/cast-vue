import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { flushPromises } from "@vue/test-utils";
import { clearEpisodeCacheForTests } from "@/player/episode";
import { closePlayer, isCurrent, player, playEpisode, resetPlayerForTests, savedPosition, seek, setRate, skip, toggle } from "@/player/engine";
import { memoryStorage, podlove } from "./fixtures";

const A = "/cast/api/audios/podlove/1/post/4/";
const B = "/cast/api/audios/podlove/2/post/5/";
let play: ReturnType<typeof vi.fn>;
let pause: ReturnType<typeof vi.fn>;
let pending: Record<string, (response: Response) => void>;

function lastAudio(): HTMLAudioElement {
  return play.mock.contexts.at(-1) as HTMLAudioElement;
}

beforeEach(() => {
  vi.stubGlobal("localStorage", memoryStorage());
  clearEpisodeCacheForTests();
  pending = {};
  play = vi.fn(function (this: HTMLAudioElement) { this.dispatchEvent(new Event("play")); return Promise.resolve(); });
  pause = vi.fn(function (this: HTMLAudioElement) { this.dispatchEvent(new Event("pause")); });
  vi.spyOn(window.HTMLMediaElement.prototype, "play").mockImplementation(play as any);
  vi.spyOn(window.HTMLMediaElement.prototype, "pause").mockImplementation(pause as any);
  vi.spyOn(window.HTMLMediaElement.prototype, "load").mockImplementation(() => {});
  vi.stubGlobal("fetch", vi.fn((url: URL) => new Promise((resolve) => { pending[url.pathname] = resolve; })));
});
afterEach(() => { resetPlayerForTests(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const answer = (path: string, title: string) => pending[path](new Response(JSON.stringify({ ...podlove(), title })));

describe("player engine", () => {
  test("loads, plays, pauses and remembers the position", async () => {
    const started = playEpisode({ apiUrl: A, title: "A", });
    expect(player.status).toBe("loading");
    expect(isCurrent(A)).toBe(true);
    answer(A, "Episode A"); await started;
    expect(player.status).toBe("ready");
    expect(player.meta?.title).toBe("Episode A");
    expect(player.duration).toBe(96);
    expect(player.playing).toBe(true);
    expect(lastAudio().src).toContain("/media/a.m4a");

    const audio = lastAudio();
    Object.defineProperty(audio, "readyState", { value: 4, configurable: true });
    seek(42); expect(audio.currentTime).toBe(42);
    skip(1000); expect(player.currentTime).toBe(96);
    seek(42);
    toggle({ apiUrl: A });
    expect(pause).toHaveBeenCalled();
    expect(player.playing).toBe(false);
    expect(savedPosition(A)).toBe(42);
    toggle({ apiUrl: A }); await flushPromises();
    expect(player.playing).toBe(true);

    setRate(1.5); expect(audio.playbackRate).toBe(1.5);
    setRate(7); expect(player.rate).toBe(1.5);

    closePlayer();
    expect(player.key).toBe("");
    expect(isCurrent(A)).toBe(false);
  });

  test("the episode asked for last wins over a slower earlier one", async () => {
    const first = playEpisode({ apiUrl: A });
    const second = playEpisode({ apiUrl: B });
    answer(B, "Episode B"); await second;
    answer(A, "Episode A"); await first;
    expect(player.meta?.title).toBe("Episode B");
    expect(isCurrent(B)).toBe(true);
    expect(play).toHaveBeenCalledTimes(1);
  });

  test("a failed load is reported and can be retried", async () => {
    const started = playEpisode({ apiUrl: A });
    pending[A](new Response("gone", { status: 500 })); await started;
    expect(player.status).toBe("error");
    expect(player.error).toContain("Could not load");
    toggle({ apiUrl: A }); await flushPromises();
    answer(A, "Episode A"); await flushPromises();
    expect(player.status).toBe("ready");
    expect(player.playing).toBe(true);
  });

  // Both browsers fire "error"; WebKit rejects play() before it, Chromium after it.
  const refused = () => new DOMException("No usable source", "NotSupportedError");

  test("goes on with the next format at the same position when one does not load", async () => {
    let reject!: (error: Error) => void;
    play.mockImplementationOnce(function (this: HTMLAudioElement) {
      this.dispatchEvent(new Event("play"));
      return new Promise((_resolve, fail) => { reject = fail; });
    });
    setRate(1.5);
    const started = playEpisode({ apiUrl: A }, 30);
    answer(A, "Episode A"); await flushPromises();
    const audio = lastAudio();
    expect(audio.src).toContain("/media/a.m4a");
    reject(refused()); await started;
    expect(player.status).toBe("ready");
    expect(player.playing).toBe(true);

    audio.dispatchEvent(new Event("error")); await flushPromises();
    expect(audio.src).toBe("https://cdn.invalid/a.mp3");
    expect(play).toHaveBeenCalledTimes(2);
    expect(player).toMatchObject({ status: "ready", playing: true, currentTime: 30 });
    Object.defineProperty(audio, "readyState", { value: 1, configurable: true });
    audio.dispatchEvent(new Event("loadedmetadata"));
    expect(audio.currentTime).toBe(30);
    expect(audio.playbackRate).toBe(1.5);
  });

  test("starts with the format the browser can play and keeps the others", async () => {
    vi.spyOn(window.HTMLMediaElement.prototype, "canPlayType").mockImplementation((type) => (type === "audio/mpeg" ? "maybe" : ""));
    const started = playEpisode({ apiUrl: A });
    answer(A, "Episode A"); await started;
    expect(lastAudio().src).toBe("https://cdn.invalid/a.mp3");
    lastAudio().dispatchEvent(new Event("error"));
    expect(lastAudio().src).toContain("/media/a.m4a");
  });

  test("does not start the next format when the reader has paused", async () => {
    const started = playEpisode({ apiUrl: A });
    answer(A, "Episode A"); await started;
    toggle({ apiUrl: A });
    lastAudio().dispatchEvent(new Event("error")); await flushPromises();
    expect(lastAudio().src).toBe("https://cdn.invalid/a.mp3");
    expect(play).toHaveBeenCalledTimes(1);
    expect(player).toMatchObject({ status: "ready", playing: false });
  });

  test("reports that no format loads and starts over at the same position", async () => {
    const started = playEpisode({ apiUrl: A }, 30);
    answer(A, "Episode A"); await started;
    play.mockImplementationOnce(() => Promise.reject(refused()));
    lastAudio().dispatchEvent(new Event("error")); await flushPromises();
    lastAudio().dispatchEvent(new Event("error"));
    expect(player).toMatchObject({ status: "error", error: "The audio could not be played.", playing: false, currentTime: 30 });

    toggle({ apiUrl: A }); await flushPromises();
    answer(A, "Episode A"); await flushPromises();
    expect(lastAudio().src).toContain("/media/a.m4a");
    expect(player).toMatchObject({ status: "ready", error: "", playing: true, currentTime: 30 });
  });

  test.each([42, 0])("reports a format that breaks while it plays and goes on at %i", async (position) => {
    window.localStorage.setItem("cast-vue:player", JSON.stringify({ positions: { ["http://localhost:3000" + A]: 70 } }));
    const started = playEpisode({ apiUrl: A });
    answer(A, "Episode A"); await started;
    const audio = lastAudio();
    Object.defineProperty(audio, "readyState", { value: 4, configurable: true });
    audio.dispatchEvent(new Event("playing"));
    seek(position);
    audio.dispatchEvent(new Event("error"));
    expect(audio.src).toContain("/media/a.m4a");
    expect(player).toMatchObject({ status: "error", playing: false, currentTime: position });

    toggle({ apiUrl: A }); await flushPromises();
    answer(A, "Episode A"); await flushPromises();
    audio.currentTime = 7;
    audio.dispatchEvent(new Event("loadedmetadata"));
    expect(audio.currentTime).toBe(position);
    expect(player).toMatchObject({ status: "ready", playing: true, currentTime: position });
  });

  // The fixture's episode lasts 96 seconds.
  function endAt(time: number) {
    const audio = lastAudio();
    Object.defineProperty(audio, "readyState", { value: 4, configurable: true });
    for (const name of ["loadedmetadata", "playing"]) audio.dispatchEvent(new Event(name));
    audio.currentTime = time;
    for (const name of ["timeupdate", "pause", "ended"]) audio.dispatchEvent(new Event(name));
    return audio;
  }

  test("an end long before the end of the episode is a broken connection, as WebKit reports it", async () => {
    const started = playEpisode({ apiUrl: A });
    answer(A, "Episode A"); await started;
    const audio = endAt(42);
    expect(audio.src).toContain("/media/a.m4a");
    expect(player).toMatchObject({ status: "error", error: "The audio could not be played.", playing: false, currentTime: 42 });
    expect(savedPosition(A)).toBe(42);

    // The browser cannot go further with what it has, but the next try can.
    skip(30);
    audio.dispatchEvent(new Event("timeupdate"));
    expect(audio.currentTime).toBe(42);
    expect(player.currentTime).toBe(72);

    toggle({ apiUrl: A }); await flushPromises();
    answer(A, "Episode A"); await flushPromises();
    audio.dispatchEvent(new Event("loadedmetadata"));
    expect(audio.currentTime).toBe(72);
    expect(player).toMatchObject({ status: "ready", error: "", playing: true, currentTime: 72 });
  });

  test("an end near the end of the episode is no failure and forgets the position", async () => {
    window.localStorage.setItem("cast-vue:player", JSON.stringify({ positions: { ["http://localhost:3000" + A]: 70 } }));
    const started = playEpisode({ apiUrl: A });
    answer(A, "Episode A"); await started;
    endAt(90);
    expect(player).toMatchObject({ status: "ready", error: "", playing: false });
    expect(savedPosition(A)).toBe(0);
  });

  test("a file shorter than the episode's data says ends normally", async () => {
    const started = playEpisode({ apiUrl: A });
    answer(A, "Episode A"); await started;
    Object.defineProperty(lastAudio(), "duration", { value: 60, configurable: true });
    endAt(60);
    expect(player).toMatchObject({ status: "ready", error: "", playing: false });
  });

  test("late media events of the previous episode never touch the next one's position", async () => {
    const first = playEpisode({ apiUrl: A });
    answer(A, "Episode A"); await first;
    const audio = lastAudio();
    Object.defineProperty(audio, "readyState", { value: 4, configurable: true });
    seek(40);
    window.localStorage.setItem("cast-vue:player", JSON.stringify({ positions: { ["http://localhost:3000" + B]: 70 } }));

    const second = playEpisode({ apiUrl: B });
    // The element still holds episode A while B loads.
    audio.dispatchEvent(new Event("timeupdate"));
    audio.dispatchEvent(new Event("pause"));
    audio.dispatchEvent(new Event("ended"));
    expect(savedPosition(B)).toBe(70);
    expect(savedPosition(A)).toBe(40);
    expect(player.currentTime).toBe(70);
    answer(B, "Episode B"); await second;
    expect(player.meta?.title).toBe("Episode B");
    expect(savedPosition(B)).toBe(70);
  });

  test("ignores a rejected play attempt after switching episodes", async () => {
    let reject!: (error: Error) => void;
    play.mockImplementationOnce(() => new Promise((_resolve, fail) => { reject = fail; }));
    const first = playEpisode({ apiUrl: A });
    answer(A, "Episode A");
    await flushPromises();

    const second = playEpisode({ apiUrl: B });
    answer(B, "Episode B");
    await second;
    reject(new DOMException("Old source", "NotSupportedError"));
    await first;

    expect(isCurrent(B)).toBe(true);
    expect(player.status).toBe("ready");
    expect(player.playing).toBe(true);
  });

  test("ignores an older rejection when a later play of the same episode succeeds", async () => {
    let reject!: (error: Error) => void;
    play.mockImplementationOnce(() => new Promise((_resolve, fail) => { reject = fail; }));
    const first = playEpisode({ apiUrl: A });
    answer(A, "Episode A");
    await flushPromises();

    await playEpisode({ apiUrl: A });
    reject(new DOMException("Interrupted", "AbortError"));
    await first;

    expect(player.playing).toBe(true);
  });

  test.each([55, 0])("queues a seek to %i for the new episode during loading", async (target) => {
    const first = playEpisode({ apiUrl: A });
    answer(A, "Episode A");
    await first;
    const audio = lastAudio();
    Object.defineProperty(audio, "readyState", { value: 4 });
    seek(40);

    const second = playEpisode({ apiUrl: B }, 70);
    skip(target - 70);
    expect(audio.currentTime).toBe(40);
    expect(player.currentTime).toBe(target);

    answer(B, "Episode B");
    await second;
    audio.dispatchEvent(new Event("loadedmetadata"));
    expect(audio.currentTime).toBe(target);
    expect(player.currentTime).toBe(target);
  });

  test("retry after a media error asks the API for fresh episode data", async () => {
    const started = playEpisode({ apiUrl: A });
    answer(A, "Episode A"); await started;
    expect(fetch).toHaveBeenCalledTimes(1);
    lastAudio().dispatchEvent(new Event("playing"));
    lastAudio().dispatchEvent(new Event("error"));
    expect(player.status).toBe("error");
    toggle({ apiUrl: A }); await flushPromises();
    expect(fetch).toHaveBeenCalledTimes(2);
    answer(A, "Episode A again"); await flushPromises();
    expect(player.status).toBe("ready");
    expect(player.meta?.title).toBe("Episode A again");
  });
});
