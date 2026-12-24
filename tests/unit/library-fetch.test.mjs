import { expect, test, vi } from "vitest";
import { createHash } from "node:crypto";

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const archive = Buffer.from("immagini");
const slice = [sha(archive), 0, 8, sha(archive)];
const bytes = Buffer.from(
  JSON.stringify({
    library: [],
    files: {},
    assets: {
      "bestiary/tokens/XMM/Wolf.webp": slice,
      "backgrounds/AU/Agent of the Ninth Quill.webp": slice,
    },
  }),
);
vi.mock("../../scripts/library-store.mjs", async (original) => {
  const store = await original();
  return { ...store, pin: { ...store.pin, sha256: "" } };
});
const { pin, copy } = await import("../../scripts/library-store.mjs");
const { fetchCopy } = await import("../../scripts/library-fetch.mjs");
pin.sha256 = sha(bytes);
const env = {
  CLOUDFLARE_API_TOKEN: "synthetic",
  CLOUDFLARE_ACCOUNT_ID: "account",
};
const bucket = (objects) => async (url) => {
  const { host, pathname } = new URL(url);
  expect(host).toBe("api.cloudflare.com");
  const data = objects[pathname.split("/objects/")[1]];
  return data ? new Response(data) : new Response("", { status: 404 });
};

test("legge dal bucket la copia dei manuali e, per il collaudo, i campioni", async () => {
  const objects = {
    ["source/" + pin.sha256 + ".json"]: bytes,
    ["media/" + sha(archive)]: archive,
  };
  for (const samples of ["", "1"]) {
    const saved = {};
    const write = (path, data) => (saved[path] = String(data));
    expect(
      await fetchCopy({ ...env, DS_SAMPLES: samples }, write, bucket(objects)),
    ).toBe(true);
    expect(saved[copy]).toBe(String(bytes));
    expect(Object.keys(saved)).toHaveLength(samples ? 2 : 1);
  }
});

test("senza credenziali o senza copia nel bucket lascia fare alla build", async () => {
  const write = vi.fn();
  expect(await fetchCopy({}, write, bucket({}))).toBe(false);
  expect(await fetchCopy(env, write, bucket({}))).toBe(false);
  expect(write).not.toHaveBeenCalled();
});

test("rifiuta una copia alterata e un accesso negato", async () => {
  const write = vi.fn();
  const key = "source/" + pin.sha256 + ".json";
  await expect(
    fetchCopy(env, write, bucket({ [key]: Buffer.from("altro") })),
  ).rejects.toThrow(/diverso/);
  await expect(
    fetchCopy(env, write, async () => new Response("", { status: 403 })),
  ).rejects.toThrow("Bucket HTTP 403");
  expect(write).not.toHaveBeenCalled();
});
