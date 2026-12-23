import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";

test("solo il rilascio manuale da main usa l’ambiente production", () => {
  const workflow = (name: string) =>
    readFileSync(`.github/workflows/${name}.yml`, "utf8");
  const beta = workflow("beta");
  expect(beta).toContain("workflow_dispatch:");
  expect(beta).not.toContain("workflow_run:");
  expect(beta).toContain("github.ref == 'refs/heads/main'");
  expect(beta).toContain("github.event_name == 'workflow_dispatch'");
  expect(beta).toMatch(/^    environment: production$/m);
  expect(workflow("preview")).toMatch(/^    environment: preview$/m);
});

test("la produzione pubblica la build con i manuali R2, prima dello schema", () => {
  const beta = readFileSync(".github/workflows/beta.yml", "utf8");
  const steps = [
    "run: pnpm test:preview",
    "pnpm build:release",
    "release-check.mjs --local",
    "run: node scripts/preview-upload.mjs",
    'commits/main" --jq .sha | tr -d \'\\r\')" = "$GITHUB_SHA"\n      - if',
    "bash scripts/backup-db.sh",
    "supabase db push --linked --yes",
    "working-directory: deploy/preview",
    "wrangler pages deploy ../../dist --project-name=dungeonspace --branch=main",
    "release-check.mjs --live",
    "wrangler pages deploy site --project-name=dungeonspace --branch=preview",
  ].map((step) => beta.indexOf(step));
  expect(steps).not.toContain(-1);
  expect(steps).toEqual([...steps].sort((a, b) => a - b));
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
  expect(verify(rows).toString()).toContain("31 migrazioni");
  const quoted = rows.map((row) => row.replace(/\d{14}/g, "`$&`"));
  expect(verify(quoted).toString()).toContain("31 migrazioni");
  expect(() => verify(quoted.slice(0, -1))).toThrow();
  expect(() => verify(rows.slice(0, -1))).toThrow();
  expect(() => verify([...rows, " | 20261221000000 | date"])).toThrow();
  expect(() => verify(rows.reverse())).toThrow();
});
