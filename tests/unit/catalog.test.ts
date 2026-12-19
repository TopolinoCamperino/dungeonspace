import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import lock from "../../sources.lock.json";
import { Registry, digest, stage } from "../../packages/domain/catalog";
const raw = readFileSync(lock.path, "utf8");
test("import ripetibile, ereditarietà, ristampe e omonimi", () => {
  const a = stage(raw, lock);
  expect(stage(raw, lock)).toEqual(a);
  expect(a.ambiguous).toEqual([
    { name: "lume delle maree", ids: ["lume-14", "lume-24"] },
  ]);
  expect(a.rows[2].text).toEqual(a.rows[1].text);
  expect(a.rows[1].reprint).toBe(a.rows[0].id);
});
test("rifiuta cicli, testi attivi, dati alterati e diritti scaduti", () => {
  for (const change of [
    { parent: "lume-blu" },
    { text: "<svg>" },
    { parent: "missing" },
    { edition: 2000 },
  ]) {
    const items = JSON.parse(raw);
    Object.assign(items[2], change);
    const s = JSON.stringify(items);
    expect(() => stage(s, { ...lock, sha256: digest(s) })).toThrow();
  }
  expect(() => stage(raw + "x", lock)).toThrow();
  expect(() => stage(raw, { ...lock, expires: "2020-01-01" })).toThrow();
});
test("release isolate e ritiro anche a cache calda", () => {
  const r = new Registry(),
    id = r.publish(raw, lock);
  r.read(id, lock).rows.pop();
  expect(r.read(id, lock).rows).toHaveLength(3);
  expect(() => r.read(id, { ...lock, revoked: true })).toThrow();
  const next = { ...lock, revision: "2" },
    id2 = r.publish(raw, next);
  expect(id2).not.toBe(id);
  expect(r.read(id2, next).rows.map((e) => e.id)).toEqual(
    r.read(id, lock).rows.map((e) => e.id),
  );
  r.withdraw(id);
  expect(() => r.read(id, lock)).toThrow();
  expect(() => r.publish(raw, lock)).toThrow();
});
