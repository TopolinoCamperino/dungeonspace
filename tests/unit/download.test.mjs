import { expect, test, vi } from "vitest";
import { download } from "../../scripts/download.mjs";

const url = "https://example.test/images/Ultroloth.webp";
const limited = (after) =>
  new Response("", {
    status: 429,
    headers: after ? { "retry-after": after } : {},
  });

test("un limite di richieste dell’host non interrompe lo scaricamento", async () => {
  vi.useFakeTimers();
  const sleep = async (ms) => void vi.advanceTimersByTime(ms);
  let left = 6;
  const began = Date.now();
  const request = async () => (left-- > 0 ? limited() : new Response("ok"));
  const bytes = await download(url, () => true, { request, sleep });
  expect(String(bytes)).toBe("ok");
  // Five quick attempts used to give up after fifteen seconds.
  expect(Date.now() - began).toBeGreaterThan(60000);
  vi.useRealTimers();
});

test("rispetta l’attesa chiesta dall’host e alla fine rinuncia", async () => {
  // Past the pause that the test above has left behind.
  vi.useFakeTimers({ now: Date.now() + 3600000 });
  const waits = [];
  const sleep = async (ms) => {
    waits.push(ms);
    vi.advanceTimersByTime(ms);
  };
  await expect(
    download(url, () => true, {
      request: async () => limited("20"),
      sleep,
      attempts: 3,
    }),
  ).rejects.toThrow("Ultroloth.webp 429");
  expect(waits).toEqual([20000, 20000]);
  vi.useRealTimers();
});

test("un file diverso da quello atteso non viene accettato", async () => {
  const sleep = async () => {};
  const request = async () => new Response("altro");
  await expect(
    download(url, () => false, { request, sleep, attempts: 2 }),
  ).rejects.toThrow("Ultroloth.webp 200");
});
