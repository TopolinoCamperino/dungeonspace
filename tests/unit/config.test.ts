import { test, expect } from "vitest";
import { readFileSync } from "node:fs";
test("server di sviluppo limitato al loopback", () => {
  expect(
    JSON.parse(readFileSync("package.json", "utf8")).scripts.dev,
  ).toContain("--host 127.0.0.1");
});
