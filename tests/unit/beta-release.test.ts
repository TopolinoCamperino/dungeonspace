import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { expect, test } from "vitest";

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
  expect(verify(rows).toString()).toContain("28 migrazioni");
  expect(() => verify(rows.slice(0, -1))).toThrow();
  expect(() => verify([...rows, " | 20261221000000 | date"])).toThrow();
  expect(() => verify(rows.reverse())).toThrow();
});
