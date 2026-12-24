import { setTimeout as wait } from "node:timers/promises";

// One pause for every download: a host that limits us needs all of them to stop.
let resume = 0;

/** Reads a file, waiting longer each time the host limits or refuses it. */
export async function download(
  url,
  valid,
  { request = fetch, sleep = wait, attempts = 8 } = {},
) {
  for (let i = 1; ; i++) {
    const pause = resume - Date.now();
    if (pause > 0) await sleep(pause);
    let status, delay;
    try {
      const res = await request(url, { signal: AbortSignal.timeout(60000) });
      const bytes = Buffer.from(await res.arrayBuffer());
      if (res.ok && valid(bytes)) return bytes;
      status = res.status;
      if (status === 429 || status === 503) {
        const asked = Number(res.headers.get("retry-after"));
        delay = Math.min(asked > 0 ? asked * 1000 : 15000 * i, 60000);
        resume = Math.max(resume, Date.now() + delay);
      }
    } catch (error) {
      status = error.name;
    }
    if (i >= attempts) throw Error(url.split("/").pop() + " " + status);
    await sleep(delay ?? 1500 * i);
  }
}
