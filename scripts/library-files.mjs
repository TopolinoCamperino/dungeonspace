import fs from "node:fs";
import { createHash } from "node:crypto";
import { revision } from "./beta-books.mjs";
const versions = {
  src: revision,
  img: "3eebc33c11495623b6b5022c041fa086897e3822",
};
export const source =
  /^(AU|RHW|EFA|FRAiF|FRHoF|AUD|DrDe(?:-[a-z]+)?|VEoR|IDRotF)$/i;
export const root = ".local/library/";
fs.mkdirSync(root, { recursive: true });
export async function collect(repo, extra = new Set()) {
  const sha = versions[repo],
    cache = root + sha + ".json";
  if (!fs.existsSync(cache)) {
    const r = await fetch(
      "https://api.github.com/repos/5etools-mirror-3/5etools-" +
        repo +
        "/git/trees/" +
        sha +
        "?recursive=1",
    );
    const tree = await r.json();
    if (tree.truncated || tree.sha !== sha)
      throw Error("Indice non verificato " + repo);
    fs.writeFileSync(cache, JSON.stringify(tree));
  }
  const files = JSON.parse(fs.readFileSync(cache)).tree.filter(
    ({ path: p, type }) => {
      if (type !== "blob" || p.includes("/foundry")) return false;
      if (repo === "img")
        return (
          extra.has(p) ||
          (/\.(webp|png|jpg|jpeg|gif|pdf)$/i.test(p) &&
            p
              .split("/")
              .some((part) =>
                [source, /^X(PHB|MM|DMG)$/i].some((re) =>
                  re.test(part.replace(/\.\w+$/, "")),
                ),
              ))
        );
      return (
        /^data\/(?:[^/]+|class\/[^/]+|bestiary\/(?:legendarygroups|bestiary-(?:mm|xmm|toa|mpmm|bam|vrgr))|spells\/sources)\.json$/.test(
          p,
        ) ||
        (/^data\/(adventure|book|spells|bestiary)\/.+\.json$/.test(p) &&
          source.test(
            p
              .replace(
                /^.+?\/(?:adventure|book|spells|bestiary)\/(?:fluff-)?\w+-/,
                "",
              )
              .slice(0, -5),
          ))
      );
    },
  );
  const queue = [...files];
  console.log(
    repo,
    files.length,
    files.reduce((s, x) => s + x.size, 0),
  );
  await Promise.all(
    Array.from({ length: 10 }, async () => {
      while (queue.length) {
        const f = queue.pop(),
          file = root + f.sha;
        const valid = (b) =>
          createHash("sha1")
            .update("blob " + b.length + "\0")
            .update(b)
            .digest("hex") === f.sha;
        if (fs.existsSync(file) && valid(fs.readFileSync(file))) continue;
        for (let i = 0; ; i++)
          try {
            const res = await fetch(
              "https://raw.githubusercontent.com/5etools-mirror-3/5etools-" +
                repo +
                "/" +
                sha +
                "/" +
                f.path.split("/").map(encodeURIComponent).join("/"),
              { signal: AbortSignal.timeout(60000) },
            );
            const bytes = Buffer.from(await res.arrayBuffer());
            if (!res.ok || !valid(bytes))
              throw Error(f.path + " " + res.status);
            fs.writeFileSync(file, bytes);
            break;
          } catch (e) {
            if (i >= 4) throw e;
            await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
          }
      }
    }),
  );
  return files;
}
