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
  expect(verify(rows).toString()).toContain("29 migrazioni");
  expect(() => verify(rows.slice(0, -1))).toThrow();
  expect(() => verify([...rows, " | 20261221000000 | date"])).toThrow();
  expect(() => verify(rows.reverse())).toThrow();
});
