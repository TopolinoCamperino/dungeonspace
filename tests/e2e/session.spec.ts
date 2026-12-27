import { expect, test, type Page } from "@playwright/test";
import {
  openDatabase,
  people,
  prepare,
  type TableDatabase,
} from "../support/table-database";

// Every action crosses the real migrations: only the network is imagined.
let base: TableDatabase;
test.beforeAll(async () => {
  test.setTimeout(60000);
  base = await openDatabase();
  await prepare(base);
});
test.afterAll(() => base?.close());

const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });
const tab = async (page: Page, name: string) => {
  const choice = page
    .getByRole("group", { name: "Pannello di gioco" })
    .getByRole("button", { name, exact: true });
  // Pressing the open one would close it.
  if ((await choice.getAttribute("aria-pressed")) !== "true")
    await choice.click();
};
/** The sheet of a character, in its own window. */
async function unfold(page: Page, name: string) {
  await tab(page, "Scheda");
  const opening = page.waitForEvent("popup");
  await page
    .getByRole("list", { name: "Personaggi" })
    .getByRole("button", { name })
    .click();
  return opening;
}
const row = (page: Page, name: string) =>
  page.locator(".board-token").filter({ hasText: name });
const log = (page: Page) => page.getByRole("log");
/** Cells are 40 points wide on a map of 20 by 15. */
async function cell(page: Page, x: number, y: number) {
  const map = page.getByLabel("Mappa tattica");
  const box = (await map.boundingBox())!;
  await map.click({
    position: {
      x: (box.width * (x + 0.5)) / 20,
      y: (box.height * (y + 0.5)) / 15,
    },
  });
}

async function pull(page: Page, from: number[], to: number[]) {
  const box = (await page.getByLabel("Mappa tattica").boundingBox())!;
  const at = ([x, y]: number[]) =>
    [
      box.x + (box.width * (x + 0.5)) / 20,
      box.y + (box.height * (y + 0.5)) / 15,
    ] as const;
  await page.mouse.move(...at(from));
  await page.mouse.down();
  await page.mouse.move(...at(to), { steps: 3 });
  await page.mouse.up();
}
/** How bright a cell is on the picture that a player has received. */
const tone = (page: Page, x: number, y: number) =>
  page.evaluate(
    async ([x, y]) => {
      const href = document
        .querySelector("[aria-label='Mappa tattica'] image")
        ?.getAttribute("href");
      if (!href) return 0;
      const image = new Image();
      image.src = href;
      await image.decode().catch(() => undefined);
      const canvas = document.createElement("canvas");
      canvas.width = 800;
      canvas.height = 600;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(image, 0, 0);
      return ctx.getImageData(x * 40 + 20, y * 40 + 20, 1, 1).data[0];
    },
    [x, y],
  );

test("un master e due giocatori giocano una sessione intera", async ({
  browser,
}) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  async function open(uid: string) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      reducedMotion: "reduce",
    });
    await base.sit(context, uid);
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("dialog", (dialog) => void dialog.accept());
    await page.goto("/access");
    await expect(page.getByRole("main")).toBeVisible();
    return page;
  }
  const master = await open(people.dm),
    mara = await open(people.mara),
    ivo = await open(people.ivo);

  // Nothing is discovered yet: only the master sees the map.
  await expect(master.getByLabel("Mappa tattica")).toBeVisible();
  await expect(mara.getByText("In attesa della mappa")).toBeVisible();

  // Two roles, two tables.
  const tabs = (page: Page) =>
    page
      .getByRole("group", { name: "Pannello di gioco" })
      .getByRole("button")
      .evaluateAll((all) => all.map((one) => one.ariaLabel));
  expect(await tabs(master)).toContain("Pedine");
  expect(await tabs(mara)).not.toContain("Pedine");
  await expect(button(mara, "Inizia la sessione")).toHaveCount(0);
  await expect(button(mara, /porta/)).toHaveCount(0);

  // Names, and the start of the session.
  await button(mara, "Il tuo account").click();
  await mara.getByLabel("Nome al tavolo").fill("Mara");
  await button(mara, "Salva nome").click();
  await expect(mara.getByText("Nome aggiornato.")).toBeVisible();
  await button(mara, "Il tuo account").click();
  await button(master, "Inizia la sessione").click();
  await expect(master.locator(".board-turn")).toContainText("Esplorazione");

  // The group enters together, the creatures stay hidden.
  await tab(master, "Pedine");
  await button(master, "Porta tutto il gruppo (2)").click();
  // Left for later, the group is still there to be placed together.
  await button(master, "Annulla").click();
  await button(master, "2 da collocare").click();
  await master.getByRole("menuitem", { name: "Tutto il gruppo" }).click();
  await expect(master.getByText("Clicca dove collocare")).toBeVisible();
  await cell(master, 2, 6);
  await expect(row(mara, "Lira")).toContainText("La tua pedina");
  await expect(row(mara, "Borin")).toBeVisible();
  await expect(row(mara, "Borin")).not.toContainText("PF");
  // The characters light what they see, up to the wall and its closed door.
  await expect.poll(() => tone(mara, 3, 6)).toBeGreaterThan(80);
  expect(await tone(mara, 12, 7)).toBeLessThan(25);
  const invent = master.locator(".muster form").last();
  await invent.getByLabel("Nome").fill("Scheletro");
  await invent.getByLabel("Quante").fill("2");
  await invent.getByLabel("PF", { exact: true }).fill("13");
  await invent.getByLabel("CA", { exact: true }).fill("1");
  await invent.getByLabel("Iniziativa").fill("-20");
  await button(master, "Aggiungi e colloca").click();
  await cell(master, 12, 7);
  await expect(row(master, "Scheletro 2")).toContainText("Nascosta");
  await expect(row(mara, "Scheletro")).toHaveCount(0);

  // The door opens, then one skeleton steps in the light.
  await button(master, "Apri porta 2").click();
  await expect(button(master, "Chiudi porta 2")).toBeVisible();
  await row(master, "Scheletro 1").click();
  await button(master, "Mostra agli altri").click();
  await expect(row(mara, "Scheletro 1")).toBeVisible();
  await expect(row(mara, "Scheletro 2")).toHaveCount(0);
  await expect.poll(() => tone(mara, 12, 7)).toBeGreaterThan(80);

  // The master uncovers a corner with the mouse, then hides it from one player.
  await button(master, "Nebbia").click();
  await pull(master, [17, 0], [19, 2]);
  await expect.poll(() => tone(ivo, 18, 1)).toBeGreaterThan(80);
  await master
    .getByRole("combobox", { name: /^Per/ })
    .selectOption({ index: 1 });
  await button(master, "Copri").click();
  await pull(master, [17, 0], [19, 2]);
  await expect
    .poll(async () =>
      [await tone(mara, 18, 1), await tone(ivo, 18, 1)].filter((n) => n < 25),
    )
    .toHaveLength(1);
  await button(master, "Seleziona").click();

  // Free walk of a player, diagonals included.
  await row(mara, "Lira").click();
  await cell(mara, 5, 9);
  await expect(row(mara, "Lira")).toContainText("6 · 10");
  await expect(row(ivo, "Lira")).toContainText("6 · 10");

  // Initiative: players for themselves, the master for the creatures.
  await button(mara, "Tira l’iniziativa").click();
  await expect(log(ivo)).toContainText("Lira · Iniziativa");
  await button(ivo, "Tira l’iniziativa").click();
  await button(master, "Tira per le creature (2)").click();
  await tab(master, "Chat");
  await expect(log(master)).toContainText("Scheletro 2 · Iniziativa");
  await expect(log(mara)).not.toContainText("Scheletro 2");
  await button(master, "Inizia scontro").click();
  for (const page of [master, mara, ivo])
    await expect(page.getByRole("heading", { name: "Round 1" })).toBeVisible();

  // Each player acts only in turn, then ends it alone.
  const heroes = { Lira: mara, Borin: ivo };
  const first = (await row(mara, "Lira").getAttribute("aria-current"))
    ? "Lira"
    : "Borin";
  const second = first === "Lira" ? "Borin" : "Lira";
  await expect(button(heroes[second], "Fine del mio turno")).toHaveCount(0);
  await button(heroes[first], "Fine del mio turno").click();
  await expect(row(heroes[second], second)).toHaveAttribute(
    "aria-current",
    "step",
  );

  // Attack from the sheet on a target. The master applies the damage.
  const hero = heroes[second],
    weapon = second === "Lira" ? "Arco lungo" : "Ascia";
  await row(hero, "Scheletro 1").click();
  await button(hero, "Prendi di mira").click();
  const own = { [second]: await unfold(hero, second) };
  await expect(own[second].locator(".dice-bar")).toContainText("Scheletro 1");
  const swing = button(own[second], "Attacca con " + weapon);
  const apply = button(master, /^Applica \d+ a Scheletro 1$/);
  // A natural 1 misses even an armour of 1.
  await expect(async () => {
    await swing.click();
    await expect(apply.first()).toBeVisible({ timeout: 1500 });
  }).toPass();
  // The total is written in the window too.
  await expect(own[second].locator("output")).toContainText(
    new RegExp(weapon + " · \\d+"),
  );
  await tab(hero, "Chat");
  await expect(log(hero)).toContainText(
    `${second} · ${weapon} contro Scheletro 1`,
  );
  await expect(log(hero)).not.toContainText("CA");
  await tab(master, "Chat");
  await apply.first().click();
  await expect(log(master)).toContainText(/Scheletro 1 −\d+ PF/);
  await expect(row(master, "Scheletro 1")).not.toContainText("13/13");
  await expect(row(hero, "Scheletro 1")).not.toContainText("PF");

  // Resources and spell slots change on the sheet, for everyone who reads it.
  own.Lira ??= await unfold(mara, "Lira");
  await button(own.Lira, "Usa Marchio").click();
  await button(own.Lira, "Usa slot di 1° livello").first().click();
  await expect(
    own.Lira.locator(".field-sheet .resources").last(),
  ).toContainText("2/3");

  // Concentration, then a fall and a roll against death.
  await row(mara, "Lira").click();
  await button(mara, "Condizioni").click();
  await mara.getByLabel("Nota").fill("Marchio del cacciatore");
  await button(mara, "Concentrazione").click();
  await expect(button(mara, "Concentrazione")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await mara.keyboard.press("Escape");
  await expect(row(ivo, "Lira")).toContainText("Concentrazione");
  await row(master, "Lira").click();
  const harm = master.locator(".piece-card .points");
  await harm.getByLabel("Punti ferita").fill("10");
  await harm.getByRole("button", { name: "Danno" }).click();
  await expect(row(mara, "Lira")).toContainText("14/24 PF");
  await tab(mara, "Chat");
  await expect(log(mara)).toContainText(
    "Lira è in concentrazione: serve un tiro salvezza su Costituzione con CD 10",
  );
  await harm.getByLabel("Punti ferita").fill("14");
  await harm.getByRole("button", { name: "Danno" }).click();
  await expect(row(ivo, "Lira")).toContainText("A terra");
  await expect(row(ivo, "Lira")).toContainText("Privo di sensi");
  await expect(row(ivo, "Lira")).not.toContainText("Concentrazione");
  await button(mara, "Tiro contro la morte").click();
  await expect(log(ivo)).toContainText("Tiro salvezza contro la morte");
  await harm.getByLabel("Punti ferita").fill("5");
  await harm.getByRole("button", { name: "Cura" }).click();
  await expect(row(mara, "Lira")).toContainText(/[56]\/24 PF/);

  // The defeated do not act: the round goes on with who is standing.
  await row(master, "Scheletro 1").click();
  await harm.getByLabel("Punti ferita").fill("40");
  await harm.getByRole("button", { name: "Danno" }).click();
  await expect(row(mara, "Scheletro 1")).toContainText("A terra");
  await button(master, "Turno successivo").click();
  await expect(row(master, "Scheletro 2")).toHaveAttribute(
    "aria-current",
    "step",
  );
  await expect(mara.locator(".board-turn")).toContainText(
    "Attendi il prossimo turno",
  );
  await button(master, "Turno successivo").click();
  await expect(master.getByRole("heading", { name: "Round 2" })).toBeVisible();
  await button(master, "Fine scontro").click();
  await expect(mara.locator(".board-turn")).toContainText("Esplorazione");

  // Loot: coins in equal parts, an item to who takes it.
  await tab(master, "Bottino");
  const add = master.locator(".loot form").last();
  await add.getByLabel("Che cosa").selectOption("Monete");
  await add.getByLabel("Quantità").fill("21");
  await add.getByRole("button", { name: "Aggiungi" }).click();
  await button(master, "Dividi le monete fra i personaggi").click();
  await expect(master.locator(".loot-row")).toHaveCount(1);
  await expect(master.locator(".loot-row")).toContainText("Oro");
  await add.getByLabel("Che cosa").selectOption("Oggetto");
  await add.getByLabel("Nome").fill("Anello opaco");
  await add.getByRole("button", { name: "Aggiungi" }).click();
  await tab(ivo, "Bottino");
  await ivo
    .locator(".loot-row")
    .filter({ hasText: "Anello opaco" })
    .getByRole("button", { name: "Prendi" })
    .click();
  await expect(ivo.locator(".loot-row")).toHaveCount(1);
  own.Borin ??= await unfold(ivo, "Borin");
  await own.Borin.getByRole("tab", { name: "Equipaggiamento" }).click();
  await expect(own.Borin.locator(".coins")).toContainText("15");
  await expect(own.Borin.locator(".field-sheet")).toContainText("Anello opaco");

  // A hit die, then a long rest for everybody.
  await button(own.Lira, "Spendi un dado vita").click();
  await expect(
    own.Lira.locator(".field-sheet .resources").first(),
  ).toContainText("2/3");
  await tab(master, "Sessione");
  await expect(master.locator(".people")).toContainText("Mara", {
    timeout: 25000,
  });
  await button(master, "Riposo lungo").click();
  await expect(master.getByText("Riposo lungo completato.")).toBeVisible();
  await expect(row(mara, "Lira")).toContainText("24/24 PF");
  await expect(
    own.Lira.locator(".field-sheet .resources").first(),
  ).toContainText("3/3");

  // The end, with a summary for the group.
  await master.getByText("Registro della sessione").click();
  await expect(master.locator(".session-log")).toContainText("Danno 10");
  await master.getByText("Concludi la sessione").click();
  await master
    .getByLabel("Riepilogo per tutto il gruppo")
    .fill("La cripta è libera.");
  await button(master, "Concludi").click();
  await expect(button(master, "Inizia la sessione").first()).toBeVisible();
  await tab(ivo, "Sessione");
  await ivo.getByText("Nella sessione precedente").click();
  await expect(ivo.getByText("La cripta è libera.")).toBeVisible();

  // Nothing is lost by closing the page.
  await mara.reload();
  await expect(row(mara, "Lira")).toContainText("6 · 10");
  await expect(row(mara, "Lira")).toContainText("24/24 PF");
  expect(errors).toEqual([]);
});
