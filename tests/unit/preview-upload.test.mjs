import { test, expect } from "vitest";
import { createHash } from "node:crypto";
import { ensureObject } from "../../scripts/preview-upload.mjs";
const bytes = Buffer.from("synthetic");
const id = createHash("sha256").update(bytes).digest("hex");
const key = "catalog/" + id + ".json";
const missing = Object.assign(new Error("missing"), {
  stderr: "The specified key does not exist.",
});
test("carica solo hash assenti e ne verifica la rilettura", async () => {
  for (const path of [key, "media/" + id, "source/" + id + ".json"]) {
    const calls = [];
    let stored;
    await ensureObject(path, bytes, async (action, object, body) => {
      expect(object).toBe("dungeonspace-preview/" + path);
      calls.push(action);
      if (action === "put") stored = body;
      if (!stored) throw missing;
      return stored;
    });
    expect(calls).toEqual(["get", "put", "get"]);
  }
});
test("non sovrascrive oggetti esistenti o corrotti e non scrive dopo errori di accesso", async () => {
  for (const value of [
    bytes,
    Buffer.from("bad"),
    "403 Forbidden",
    "404 unknown bucket",
    "timeout",
  ]) {
    const calls = [];
    const result = ensureObject(key, bytes, async (action) => {
      calls.push(action);
      if (typeof value === "string")
        throw Object.assign(new Error(value), { stderr: value });
      return value;
    });
    if (value === bytes) await result;
    else await expect(result).rejects.toThrow();
    expect(calls).toEqual(["get"]);
  }
});
test("rifiuta percorsi estranei, dati errati e riletture non conformi", async () => {
  await expect(ensureObject("../" + key, bytes)).rejects.toThrow(/Percorso/);
  await expect(ensureObject(key, Buffer.from("bad"))).rejects.toThrow(/locale/);
  let first = true;
  await expect(
    ensureObject(key, bytes, async () => {
      if (first) {
        first = false;
        throw missing;
      }
      return Buffer.from("bad");
    }),
  ).rejects.toThrow(/diverso/);
});
test("un archivio che la build non ha deve essere già nel bucket", async () => {
  const media = "media/" + id;
  await ensureObject(media, undefined, async () => bytes);
  const calls = [];
  await expect(
    ensureObject(media, undefined, async (action) => {
      calls.push(action);
      throw missing;
    }),
  ).rejects.toThrow(/assente/);
  expect(calls).toEqual(["get"]);
});
