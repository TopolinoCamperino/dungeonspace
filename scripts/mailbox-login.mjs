import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { expect } from "@playwright/test";

const callback = "http://127.0.0.1:5191/access";
const auth = "http://127.0.0.1:54321/auth/v1";
async function mailpit(path) {
  const res = await fetch("http://127.0.0.1:54324/api/v1/" + path, {
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  assert.ok(res.ok, "Casella di prova non disponibile");
  return res.json();
}

async function inbox(email) {
  const { messages } = await mailpit("messages");
  return messages
    .filter((m) => m.To.length === 1 && m.To[0].Address === email)
    .map((m) => m.ID);
}

// The temporary Auth project requires 1s between sends to the same address.
const nextSend = new Map();

// Keep links, message bodies and browser credentials out of runner output.
export async function login(browser, email) {
  assert.ok(["dm", "guest", "second"].some((id) => email === id + "@mail.dungeonspace.dev"));
  const page = await browser.newPage();
  await page.goto(callback);
  const remaining = (nextSend.get(email) ?? 0) - performance.now();
  if (remaining > 0) await delay(Math.ceil(remaining));
  const previous = new Set(await inbox(email));
  await page.getByRole("button", {name: "Accedi con un link"}).click();
  await page.getByLabel("Email", {exact:true}).fill(email);
  const sent = page.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().startsWith(auth + "/otp?"),
    { timeout: 10000 },
  );
  await page.getByRole("button", { name: "Invia link di accesso" }).click();
  const response = await sent;
  if (!response.ok()) {
    const body = await response.json();
    const error = body.error_code ?? body.code ?? response.headers()["x-sb-error-code"];
    const code = typeof error === "string" && /^[a-z_]{1,60}$/.test(error) ? error : "unknown";
    throw Error("Invio del link " + response.status() + " " + code);
  }
  nextSend.set(email, performance.now() + 1000);
  await expect(page.getByRole("status")).toContainText("controlla la posta");
  let ids;
  await expect.poll(async () => {
    ids = (await inbox(email)).filter((id) => !previous.has(id));
    return ids.length;
  }, { timeout: 10000, message: "Attesa della nuova email locale" }).toBe(1);
  const { HTML } = await mailpit("message/" + encodeURIComponent(ids[0]));
  const href = HTML.match(/href=["']([^"']+)["']/i)?.[1];
  assert.ok(href, "Link mancante nel messaggio");
  try {
    const url = new URL(href.replaceAll("&amp;", "&"));
    if (url.origin + url.pathname !== auth + "/verify" ||
        url.searchParams.get("redirect_to") !== callback ||
        !url.searchParams.get("token")) throw Error();
    await page.goto(url.href);
    await page.waitForURL((u) => u.origin + u.pathname === callback && !u.hash && !u.search,
      { timeout: 10000 });
    await page.getByRole("button", { name: "Esci", exact: true }).waitFor({ timeout: 10000 });
  } catch {
    throw Error("Accesso dalla nuova email locale non riuscito");
  }
  console.log("Ingresso dal modulo e dalla nuova email locale verificato");
  return page;
}
