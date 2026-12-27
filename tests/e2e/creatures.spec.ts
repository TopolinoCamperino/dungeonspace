import { createHash } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { libraryIndex } from "../support/library-index";
import {
  openDatabase,
  people,
  prepare,
  type TableDatabase,
} from "../support/table-database";

let base: TableDatabase;
test.beforeAll(async () => {
  test.setTimeout(60000);
  base = await openDatabase();
  await prepare(base);
});
test.afterAll(() => base?.close());

const one = (name: string, text: string) => ({ name, entries: [text] });
const drake = {
  name: "Test Drake",
  source: "XMM",
  size: ["M"],
  ac: [14],
  hp: { average: 40, formula: "6d8 + 13" },
  speed: { walk: 30 },
  str: 16,
  dex: 12,
  con: 14,
  int: 8,
  wis: 12,
  cha: 10,
  cr: "4",
  skill: { perception: "+5" },
  action: [
    one("Multiattack", "The drake makes two attacks."),
    one(
      "Bite",
      "{@atkr m} {@hit 6}, reach 5 ft. {@h}10 ({@damage 2d6 + 3}) Piercing damage. The target makes a {@dc 13} Constitution saving throw or takes 7 ({@damage 2d6}) Poison damage.",
    ),
    one("Howl", "{@actSave wis} {@dc 14}. {@actSaveFail} Frightened."),
    one(
      "Breath {@recharge 5}",
      "{@actSave dex} {@dc 14}. {@actSaveFail} 21 ({@damage 6d6}) Cold damage.",
    ),
  ],
  legendary: [one("Tail", "One Bite attack.")],
  trait: [one("Burst", "{@actSave dex} {@dc 11}. {@damage 2d4} Fire damage.")],
  spellcasting: [
    {
      name: "Spellcasting",
      type: "spellcasting",
      headerEntries: ["Spell save {@dc 15}."],
      daily: { "1e": ["{@spell Fireball|XPHB}"] },
    },
  ],
};
const fireball = {
  name: "Fireball",
  source: "XPHB",
  level: 3,
  school: "V",
  time: [{ number: 1, unit: "action" }],
  range: { type: "point", distance: { type: "feet", amount: 150 } },
  components: { v: true },
  duration: [{ type: "instant" }],
  savingThrow: ["dexterity"],
  entries: ["Each creature takes {@damage 8d6} Fire damage."],
};

/** The manuals, with one creature and one spell in the first volume. */
async function shelve(page: Page) {
  const index = libraryIndex();
  const pack = JSON.stringify({
    p0: { monster: [drake], spell: [fireball] },
  });
  const hash = createHash("sha256").update(pack).digest("hex");
  index.packs.p0 = hash;
  const put = (category: string, source: string, more: object) =>
    Object.assign(
      index.rows.find(
        (row) =>
          row.source === source &&
          row.category === (category === "monster" ? "item" : category),
      )!,
      { category, index: 0, ...more },
    );
  put("monster", "XMM", { entry: "drake", label: "Test Drake" });
  put("spell", "XPHB", { entry: "fireball", label: "Fireball" });
  await page.route("**/catalog.json", (route) =>
    route.fulfill({ json: index }),
  );
  await page.route("**/catalog-data/" + hash, (route) =>
    route.fulfill({ body: pack, contentType: "application/json" }),
  );
}

test("ogni creatura ha una scheda intera da giocare", async ({ browser }) => {
  test.setTimeout(120000);
  const { cid, rpc } = base;
  const [drakeId] = (await rpc(people.dm, "add_creatures", {
    cid,
    name: "Draco",
    copies: 1,
    hits: 40,
    footprint: 1,
    sheet: { entry: "drake", source: "XMM", ac: 14, init: 1, speed: 30 },
  })) as string[];
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
  });
  await base.sit(context, people.dm);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await shelve(page);
  await page.goto("/access");
  const button = (name: string | RegExp) =>
    page.getByRole("button", { name, exact: typeof name === "string" });
  const tab = async (name: string) => {
    const choice = page
      .getByRole("group", { name: "Pannello di gioco" })
      .getByRole("button", { name, exact: true });
    // Pressing the open one would close it.
    if ((await choice.getAttribute("aria-pressed")) !== "true")
      await choice.click();
  };
  const row = (name: string) =>
    page.locator(".board-token").filter({ hasText: name });
  const log = page.getByRole("log");
  const sheet = page.locator(".creature");
  const used = async (id: string) => {
    const board = (await rpc(people.dm, "read_board", { cid })) as {
      tokens: { id: string; monster?: { used?: object } }[];
    };
    return board.tokens.find((t) => t.id === id)?.monster?.used ?? {};
  };

  // From the manual.
  const unfold = () => button("Apri la scheda").click();
  const cell = async (x: number, y: number) => {
    const map = page.getByLabel("Mappa tattica");
    const box = (await map.boundingBox())!;
    await map.click({
      position: {
        x: (box.width * (x + 0.5)) / 20,
        y: (box.height * (y + 0.5)) / 15,
      },
    });
  };
  await button("1 da collocare").click();
  await page.getByRole("menuitem", { name: "Draco" }).click();
  await cell(3, 3);
  await row("Draco").click();
  // The button lists the characters, a creature opens from its piece.
  await tab("Scheda");
  await expect(page.getByRole("list", { name: "Personaggi" })).toBeVisible();
  await unfold();
  await expect(
    sheet.getByRole("heading", { name: "Azioni", exact: true }),
  ).toBeVisible();
  await button("Bite").click();
  await button("Bite · 2d6 veleno").click();
  await button("Howl").click();
  await button("Multiattack").click();
  await button("Burst").click();
  await button("Percezione +5").click();
  await button("Prova di Forza +3").click();
  await tab("Chat");
  for (const text of [
    "Bite · TS Costituzione CD 13",
    "Draco · Howl · TS Saggezza CD 14",
    "Draco · Multiattack",
    "Burst · TS Destrezza CD 11",
    "Percezione",
    "Prova di Forza",
  ])
    await expect(log).toContainText(text);
  await unfold();

  // Uses run out and come back.
  await button("Breath (ricarica 5)").click();
  await expect(button("Breath (ricarica 5)")).toBeDisabled();
  await expect(button("Tira la ricarica")).toBeVisible();
  await button("Recupera Breath (ricarica 5)").click();
  await expect(button("Breath (ricarica 5)")).toBeEnabled();
  await button("Tail").click();
  await expect.poll(() => used(drakeId)).toEqual({ "Azioni leggendarie": 1 });
  await sheet.getByText("Fireball", { exact: true }).first().click();
  await button("Fireball").click();
  await expect(button("Fireball")).toBeDisabled();
  await tab("Chat");
  await expect(log).toContainText("Fireball · TS Destrezza CD 15");
  await unfold();
  await button("Recupera tutti gli usi").click();
  await expect.poll(() => used(drakeId)).toEqual({});

  // Invented: written once for both copies.
  await tab("Pedine");
  const invent = page.locator(".muster form").last();
  await invent.getByLabel("Nome").fill("Bruto");
  await invent.getByLabel("Quante").fill("2");
  await invent.getByLabel("PF", { exact: true }).fill("20");
  await button("Aggiungi e colloca").click();
  await expect(page.getByText("Clicca dove collocare")).toBeVisible();
  await cell(6, 3);
  await expect(row("Bruto 2")).toBeVisible();
  await row("Bruto 1").click();
  await unfold();
  await sheet.getByText("Compila la scheda").click();
  const form = sheet.locator("form");
  await form.getByLabel("Forza", { exact: true }).fill("18");
  await form.getByLabel("Abilità").fill("Atletica");
  await form.getByLabel("Nome", { exact: true }).fill("Mazza");
  await form.getByLabel("Bonus per colpire").fill("6");
  await form.getByLabel("Danni").fill("2d8+4 contundenti");
  await button("Salva la scheda").click();
  await expect(form.getByRole("alert")).toContainText("Percezione +5");
  await form.getByLabel("Abilità").fill("Atletica +7");
  await button("Salva la scheda").click();
  await button("Mazza").click();
  await expect(button("Prova di Forza +4")).toBeVisible();
  await row("Bruto 2").click();
  await expect(button("Mazza")).toBeVisible();
  await button("Atletica +7").click();
  await tab("Chat");
  await expect(log).toContainText("Mazza");
  await expect(log).toContainText("Atletica");
  await unfold();
  await button("Aggiungi una copia").click();
  await expect(page.getByText("Clicca dove collocare")).toBeVisible();
  await cell(6, 6);
  // Three copies take one place in the row.
  await expect(row("Bruto")).toHaveCount(1);
  await row("Bruto").click();
  await page.getByRole("menuitemcheckbox", { name: "Bruto 3" }).click();
  await expect(button("Mazza")).toBeVisible();
  expect(errors).toEqual([]);
});
