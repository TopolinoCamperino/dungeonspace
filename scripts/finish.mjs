import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const head = () => [
  git("branch", "--show-current"),
  git("rev-parse", "HEAD"),
  git("status", "--porcelain"),
  git("remote", "get-url", "--push", "origin"),
];
const before = head();
const [branch, sha, dirty, url] = before;
if (
  !/^codex\/[a-z0-9-]+$/.test(branch) ||
  dirty ||
  !/^https:\/\/github\.com\/TopolinoCamperino\/dungeonspace(?:\.git)?$/i.test(
    url,
  )
)
  throw Error("Controlla branch codex, origin e modifiche non registrate");
if (!git("rev-list", "origin/main..HEAD"))
  throw Error("Nessun commit da pubblicare");
for (const file of git("ls-files", "-z").split("\0").filter(Boolean)) {
  if (
    /(^|\/)\.env(?!\.example$)|\.(pem|key|glb|webp|zip)$/i.test(file) ||
    /github_pat_[a-zA-Z0-9_]{30,}|ghp_\w{30,}|-----BEGIN (RSA |EC )?PRIVATE KEY-----/.test(
      readFileSync(file, "utf8"),
    )
  )
    throw Error("Controlla " + file);
}
git("diff", "--check", "origin/main...HEAD");
execFileSync(process.execPath, [process.env.npm_execpath, "verify"], {
  stdio: "inherit",
});
if (JSON.stringify(head()) !== JSON.stringify(before))
  throw Error("Checkout modificato durante i test");
execFileSync(
  "git",
  ["push", "--set-upstream", "origin", branch + ":refs/heads/" + branch],
  { stdio: "inherit" },
);
console.log("Pubblicato", sha);
