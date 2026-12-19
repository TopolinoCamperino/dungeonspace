import { test, expect } from "vitest";
import { mkdtempDisposableSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import lock from "../../sources.lock.json";
import { ReleaseStore } from "../../packages/domain/release";
test("staging, migrazione, rollback e revoca persistono al riavvio", () => {
  const temp = mkdtempDisposableSync(join(tmpdir(), "ds-catalog-"));
  try {
    const first = new ReleaseStore(temp.path),
      raw = readFileSync(lock.path, "utf8");
    const a = first.publish(raw, lock);
    expect(first.publish(raw, lock)).toEqual(a);
    first.migrate(a.hash, lock, ["lume-24"]);
    const second = new ReleaseStore(temp.path);
    const v2 = { ...lock, revision: "2" },
      b = second.publish(raw, v2);
    expect(b.hash).not.toEqual(a.hash);
    expect(() => second.migrate(b.hash, v2, ["missing"])).toThrow();
    expect(second.active(lock).release).toEqual(a);
    second.migrate(b.hash, v2, second.active(lock).refs);
    expect(first.active(v2).release).toEqual(b);
    second.withdraw(b.hash);
    expect(() => first.active(v2)).toThrow();
    expect(() => first.publish(raw, v2)).toThrow();
    first.migrate(a.hash, lock, ["lume-24"]);
    expect(second.active(lock).release).toEqual(a);
    expect(() => second.active({ ...lock, revoked: true })).toThrow();
  } finally {
    temp.remove();
  }
});
