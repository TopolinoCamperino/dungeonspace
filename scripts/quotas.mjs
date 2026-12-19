import { statSync, readdirSync } from "node:fs";
import { join } from "node:path";
export function report({ files, bytes, max }, sha, run) {
  if (
    !/^[a-f0-9]{40}$/.test(sha) ||
    !/^\d+$/.test(run) ||
    ![bytes, max, files].every((v) => Number.isSafeInteger(v) && v >= 0)
  )
    throw Error("Metriche non valide");
  const warn =
    files >= 16000 || max >= 20 * 1024 ** 2 || bytes >= 50 * 1024 ** 2;
  const stop = files > 20000 || max > 25 * 1024 ** 2;
  return {
    warn,
    stop,
    line: JSON.stringify({ sha, run, files, bytes, max, warn, stop }),
  };
}
export function collect(dir) {
  let files = 0,
    bytes = 0,
    max = 0;
  function scan(path) {
    for (const f of readdirSync(path, { withFileTypes: true })) {
      const child = join(path, f.name);
      if (f.isDirectory()) {
        scan(child);
        continue;
      }
      if (!f.isFile()) throw Error("Elemento inatteso");
      const { size } = statSync(child);
      files++;
      bytes += size;
      max = Math.max(max, size);
    }
  }
  scan(dir);
  return { files, bytes, max };
}
