import { test, expect } from "vitest";
import { report } from "../../scripts/quotas.mjs";
const sha = "a".repeat(40);
test("avviso senza dati utente e blocco prima dell'upload", () => {
  const data = {
    files: 1,
    bytes: 22 * 1024 ** 2,
    max: 22 * 1024 ** 2,
    private: "test@example.com",
  };
  const result = report(data, sha, "22");
  expect(result.warn).toBe(true);
  expect(result.stop).toBe(false);
  expect(result.line).not.toContain("example.com");
  expect(report({ ...data, files: 20001 }, sha, "23").stop).toBe(true);
  expect(() => report(data, "test@example.com", "23")).toThrow();
});
