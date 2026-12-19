import {
  mkdirSync,
  writeFileSync,
  readFileSync,
  existsSync,
  renameSync,
} from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { stage } from "./catalog.ts";
type Lock = Parameters<typeof stage>[1];
type Manifest = ReturnType<typeof stage>;
export class ReleaseStore {
  private root: string;
  constructor(folder: string) {
    this.root = folder;
    mkdirSync(folder, { recursive: true });
  }
  private path(id: string) {
    if (!/^[a-f0-9]{64}$/.test(id)) throw Error("Identificativo non valido");
    return join(this.root, id);
  }
  publish(raw: string, lock: Lock) {
    const release = stage(raw, lock);
    const dir = this.path(release.hash);
    if (!existsSync(dir)) {
      const temp = join(this.root, "staging-" + randomUUID());
      mkdirSync(temp);
      writeFileSync(join(temp, "input.json"), raw, { flag: "wx" });
      writeFileSync(join(temp, "manifest.json"), JSON.stringify(release), {
        flag: "wx",
      });
      renameSync(temp, dir);
    }
    return this.read(release.hash, lock);
  }
  read(id: string, lock: Lock): Manifest {
    const dir = this.path(id);
    if (existsSync(dir + ".withdrawn")) throw Error("Release ritirata");
    const result = stage(readFileSync(join(dir, "input.json"), "utf8"), lock);
    if (
      result.hash !== id ||
      JSON.stringify(result) !==
        readFileSync(join(dir, "manifest.json"), "utf8")
    )
      throw Error("Manifesto non valido");
    return result;
  }
  migrate(id: string, lock: Lock, refs: string[]) {
    const target = this.read(id, lock);
    const index = new Set(target.rows.map((r) => r.id));
    if (refs.some((ref) => !index.has(ref))) throw Error("Riferimento assente");
    const tmp = join(this.root, "next-" + randomUUID());
    writeFileSync(tmp, JSON.stringify({ id, refs }), { flag: "wx" });
    renameSync(tmp, join(this.root, "active.json"));
  }
  active(lock: Lock) {
    const { id, refs } = JSON.parse(
      readFileSync(join(this.root, "active.json"), "utf8"),
    );
    return { release: this.read(id, lock), refs };
  }
  withdraw(id: string) {
    const marker = this.path(id) + ".withdrawn";
    if (!existsSync(marker)) writeFileSync(marker, "revoked", { flag: "wx" });
  }
}
