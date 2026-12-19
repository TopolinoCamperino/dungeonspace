import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();

export function finish(
  run = git,
  verify = () =>
    execFileSync(process.execPath, [process.env.npm_execpath, "verify"], {
      stdio: "inherit",
    }),
  read = readFileSync,
) {
  const head = () => [
    run("branch", "--show-current"),
    run("rev-parse", "HEAD"),
    run("status", "--porcelain"),
    run("remote", "get-url", "--push", "origin"),
  ];
  const before = head();
  const [branch, sha, dirty, url] = before;
  if (
    !/^codex\/[0-9]+-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(branch) ||
    dirty ||
    !/^https:\/\/github\.com\/TopolinoCamperino\/dungeonspace(?:\.git)?$/i.test(
      url,
    )
  )
    throw Error(
      "Controlla branch codex/numero-descrizione, origin e modifiche non registrate",
    );
  const ref = "refs/heads/" + branch;
  const remote = () => run("ls-remote", "--heads", url, ref).split(/\s/)[0];
  if (!run("rev-list", "--max-count=1", "origin/main..HEAD"))
    throw Error("Nessun commit oltre origin/main");
  if (remote() === sha) {
    console.log("Commit già pubblicato", sha);
    return;
  }
  for (const file of run("ls-files", "-z").split("\0").filter(Boolean)) {
    if (
      /(^|\/)\.env(?!\.example$)|\.(pem|key|glb|webp|zip)$/i.test(file) ||
      /github_pat_[a-zA-Z0-9_]{30,}|ghp_\w{30,}|-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(
        read(file, "utf8"),
      )
    )
      throw Error("Controlla " + file);
  }
  run("diff", "--check", "origin/main...HEAD");
  verify();
  if (JSON.stringify(head()) !== JSON.stringify(before))
    throw Error("Checkout modificato durante i test");
  run("push", "--set-upstream", "origin", branch + ":" + ref);
  if (remote() !== sha) throw Error("SHA remoto diverso dal commit verificato");
  console.log("Pubblicato", sha);
}
