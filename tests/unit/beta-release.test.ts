import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";

test("il rilascio parte da main, dopo i controlli dello stesso commit", () => {
  const beta = readFileSync(".github/workflows/beta.yml", "utf8");
  expect(beta).toMatch(
    /^on:\n  push:\n    branches: \[main\]\n  workflow_dispatch:$/m,
  );
  expect(beta).not.toContain("pull_request");
  expect(beta).toContain("github.ref == 'refs/heads/main'");
  expect(beta).toMatch(/^    environment: production$/m);
  // Every step after the gate depends on it.
  const after = beta
    .slice(beta.indexOf("id: gate"), beta.indexOf("\n  superseded:"))
    .split(/^      - /m)
    .slice(1);
  expect(after).toHaveLength(7);
  for (const step of after)
    expect(step).toContain("if: steps.gate.outputs.ready");
});

test("un rilascio che lascia il posto non risulta riuscito", () => {
  const beta = readFileSync(".github/workflows/beta.yml", "utf8");
  const [publish, superseded] = beta.split("\n  superseded:\n");
  expect(superseded).toContain(
    "if: needs.publish.outputs.superseded == 'true'",
  );
  expect(superseded).toContain("$GITHUB_RUN_ID/cancel");
  // Only the job without project code can cancel runs.
  expect(publish).not.toContain("actions: write");
  expect(superseded).not.toMatch(/uses:|secrets\./);
});

test("l’immagine dei browser ha la versione di Playwright del progetto", () => {
  const check = readFileSync(".github/workflows/check.yml", "utf8");
  const [, version] = readFileSync("pnpm-lock.yaml", "utf8").match(
    /^  '@playwright\/test@([\d.]+)':$/m,
  )!;
  expect(check).toContain(
    "container: mcr.microsoft.com/playwright:v" + version + "-noble",
  );
});

test("i controlli divisi su più job eseguono tutto pnpm verify", () => {
  const check = readFileSync(".github/workflows/check.yml", "utf8");
  const { scripts } = JSON.parse(readFileSync("package.json", "utf8"));
  // A step added to pnpm verify must reach CI too.
  expect(check).toContain(
    "run: " + scripts.verify.replace(" && pnpm e2e", "") + "\n",
  );
  expect(scripts.verify).toMatch(/ && pnpm e2e$/);
  expect(check).toContain("browser: [chromium, firefox, webkit]");
  const [, parts] = check.match(/shard: \[(.+)\]/)!;
  const [, total] = check.match(/--shard=\$\{\{ matrix\.shard \}\}\/(\d+)/)!;
  expect(parts.split(", ").map(Number)).toEqual(
    Array.from({ length: Number(total) }, (_, i) => i + 1),
  );
});

test("la prova dei manuali fa parte dei controlli di main", () => {
  const check = readFileSync(".github/workflows/check.yml", "utf8");
  const library = check.slice(check.indexOf("  library:"));
  expect(library).toContain("github.ref == 'refs/heads/main'");
  expect(library).toContain("run: pnpm test:library");
  // The bucket token is used only before the dependencies, and only there.
  expect(check.indexOf("CLOUDFLARE")).toBeGreaterThan(
    check.indexOf("  library:"),
  );
  expect(library.lastIndexOf("CLOUDFLARE")).toBeLessThan(
    library.indexOf("npm install"),
  );
});

test("prima del controllo di main non si pubblica nulla", () => {
  const beta = readFileSync(".github/workflows/beta.yml", "utf8");
  const steps = [
    "pnpm build:release",
    "release-check.mjs --local",
    "id: gate",
    "release-check.mjs --content",
    "run: node scripts/preview-upload.mjs\n",
    "run: node scripts/preview-upload.mjs --source",
    "bash scripts/migrate-db.sh",
    "wrangler pages deploy ../../dist --project-name=dungeonspace --branch=main",
    "release-check.mjs --live",
  ].map((step) => beta.indexOf(step));
  expect(steps).not.toContain(-1);
  expect(steps).toEqual([...steps].sort((a, b) => a - b));
});

test("la copia precede ogni migrazione e si salta se non ce ne sono", () => {
  const dir = mkdtempSync(join(tmpdir(), "ds-migrate-"));
  try {
    const script = join(dir, "migrate-db.sh");
    writeFileSync(script, readFileSync("scripts/migrate-db.sh"));
    writeFileSync(
      join(dir, "backup-db.sh"),
      'echo BACKUP; exit "${BACKUP_EXIT:-0}"',
    );
    writeFileSync(
      join(dir, "supabase"),
      '#!/usr/bin/env bash\nif [[ "$*" == *--dry-run* ]]; then echo "$PLAN" >&2; exit "${PLAN_EXIT:-0}"; fi\necho PUSH\n',
    );
    chmodSync(join(dir, "supabase"), 0o755);
    const run = (env: Record<string, string>) => {
      const { status, stdout } = spawnSync("bash", [script], {
        encoding: "utf8",
        env: { ...process.env, PATH: dir + ":" + process.env.PATH, ...env },
      });
      return [status, stdout.match(/BACKUP|PUSH/g) ?? []];
    };
    const pending = "Would push these migrations:";
    expect(run({ PLAN: pending })).toEqual([0, ["BACKUP", "PUSH"]]);
    expect(run({ PLAN: pending, BACKUP_EXIT: "1" })).toEqual([1, ["BACKUP"]]);
    expect(run({ PLAN: "Remote database is up to date." })).toEqual([0, []]);
    expect(run({ PLAN: "altro" })).toEqual([1, []]);
    expect(run({ PLAN: pending, PLAN_EXIT: "1" })).toEqual([1, []]);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("la beta richiede tutte le versioni remote in ordine", () => {
  const rows = readdirSync("supabase/migrations")
    .sort()
    .map((file) => {
      const id = file.slice(0, 14);
      return "  " + id + " | " + id + " | date";
    });
  const verify = (lines: string[]) =>
    execFileSync(
      process.execPath,
      ["scripts/beta-migrations.mjs", "--linked"],
      {
        input: [" Local | Remote | Time (UTC)", ...lines].join("\r\n"),
        stdio: "pipe",
      },
    );
  expect(verify(rows).toString()).toContain("47 migrazioni");
  const quoted = rows.map((row) => row.replace(/\d{14}/g, "`$&`"));
  expect(verify(quoted).toString()).toContain("47 migrazioni");
  expect(() => verify(quoted.slice(0, -1))).toThrow();
  expect(() => verify(rows.slice(0, -1))).toThrow();
  expect(() => verify([...rows, " | 20261221000000 | date"])).toThrow();
  expect(() => verify(rows.reverse())).toThrow();
});
