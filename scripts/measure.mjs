import { createServer } from "vite";
import { chromium } from "@playwright/test";
import { performance } from "node:perf_hooks";
import assert from "node:assert/strict";
process.env.DS_TEST = "1";
const server = await createServer({
  server: { host: "127.0.0.1", port: 5193, strictPort: true },
});
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
});
try {
  await server.listen();
  const base = "http://127.0.0.1:5193";
  const client = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
  });
  const master = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
  });
  await client.goto(base + "/access");
  const tableLoaded = await client.evaluate(() =>
    performance
      .getEntriesByType("resource")
      .some((r) => r.name.includes("table.tsx") || r.name.includes("three.js")),
  );
  assert.equal(tableLoaded, false);
  const t = performance.now();
  await client.goto(base);
  await client.getByTestId("pos0").waitFor();
  const startup = performance.now() - t;
  await master.goto(base + "/#test-dm");
  await master.getByText("Master", { exact: true }).waitFor();
  const values = [];
  for (let i = 0; i < 200; i++) {
    const start = performance.now();
    const ok = await master.evaluate(
      async (revision) =>
        (
          await fetch("/table/command", {
            method: "POST",
            headers: {
              authorization: "Bearer test-dm",
              "content-type": "application/json",
            },
            body: JSON.stringify({ revision, action: { type: "door" } }),
          })
        ).ok,
      i,
    );
    assert.ok(ok);
    await client
      .getByText(i % 2 ? "Porta chiusa" : "Porta aperta", { exact: true })
      .waitFor({ timeout: 5000 });
    values.push(performance.now() - start);
  }
  values.sort((a, b) => a - b);
  console.log(
    JSON.stringify({
      browser: browser.version(),
      viewport: "1920x1080",
      gpu: "SwiftShader",
      transport: "loopback SSE",
      clients: 2,
      actions: 200,
      tableLoaded,
      startupMs: Math.round(startup),
      medianMs: Math.round(values[99]),
      p95Ms: Math.round(values[189]),
      maxMs: Math.round(values[199]),
    }),
  );
} finally {
  await browser.close();
  await server.close();
}
