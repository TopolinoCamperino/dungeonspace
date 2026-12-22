import fs from "node:fs";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
import assert from "node:assert/strict";
import { root } from "./library-files.mjs";
import { digest } from "./srd-projection.mjs";

const assets = JSON.parse(fs.readFileSync(root + "assets.json"));
const queue = [...new Set(Object.values(assets).map((a) => a[0]))];
await Promise.all(
  Array.from({ length: 3 }, async () => {
    while (queue.length) {
      const hash = queue.pop();
      assert(/^[a-f0-9]{64}$/.test(hash));
      const file = root + hash + ".bin",
        check = file + ".check";
      assert.equal(digest(fs.readFileSync(file)), hash);
      const run = (action, path) =>
        promisify(execFile)(
          process.execPath,
          [
            process.argv[2],
            "r2",
            "object",
            action,
            "dungeonspace-preview/media/" + hash,
            "--remote",
            "--file",
            path,
          ],
          { windowsHide: true },
        );
      for (let i = 0; ; i++)
        try {
          try {
            await run("get", check);
          } catch (error) {
            if (!/does not exist|not found|NoSuchKey|404/i.test(String(error.stderr))) throw error;
            await run("put", file);
            await run("get", check);
          }
          assert.equal(digest(fs.readFileSync(check)), hash);
          console.log(hash.slice(0, 8), queue.length);
          break;
        } catch (e) {
          if (i >= 3) throw e;
        }
    }
  }),
);
