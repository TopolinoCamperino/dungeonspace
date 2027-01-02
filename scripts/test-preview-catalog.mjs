import { verifyArtifacts } from "./preview-artifacts.mjs";
import { execFileSync } from "node:child_process";
import { chromium, expect } from "@playwright/test";
import { preview } from "vite";
import { readFileSync } from "node:fs";
import { books } from "./books-worker.mjs";
import { openCopy, root, sampleArchives } from "./library-store.mjs";

verifyArtifacts(
  execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
  {
    VITE_SUPABASE_URL: "https://ds-test.supabase.co",
    VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_synthetic_preview_test",
  },
  true,
);
const { packs, mediaVersion } = JSON.parse(
  readFileSync("dist/catalog.json", "utf8"),
);

// Only the sample archives are answered, with or without all the others.
const manuals = openCopy().assets;
const archives = sampleArchives(manuals);

const server = await preview({
  preview: { host: "127.0.0.1", port: 5196, strictPort: true },
});
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
  page.setDefaultTimeout(5000);
  await page.addInitScript(() =>
    localStorage.setItem(
      "sb-ds-test-auth-token",
      JSON.stringify({
        user: { id: "owner", email: "owner@example.test" },
        access_token: "test",
        refresh_token: "fixture",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        token_type: "bearer",
      }),
    ),
  );
  let saved;
  expect(packs && mediaVersion).toBeTruthy();
  const failures = [401, 404];
  const legacyPickers = [];
  let rpc = 0,
    files = 0;
  await page.route("https://ds-test.supabase.co/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.includes("compendium")) rpc++;
    if (path.endsWith("/sheet_origins") || path.endsWith("/available_spells"))
      legacyPickers.push(path);
    if (path.endsWith("/save_sheet")) {
      const { sid, payload } = route.request().postDataJSON();
      saved = { sheet_id: sid, player: "owner", data: payload, revision: 1 };
      return route.fulfill({ json: 1 });
    }
    if (path.endsWith("/sheets") && saved)
      return route.fulfill({ json: [saved] });
    return route.fulfill({
      json: path.endsWith("/campaigns")
        ? [{ id: "room", name: "Il pozzo", owner_id: "owner" }]
        : [],
    });
  });
  await page.route("https://raw.githubusercontent.com/**", (route) => {
    if (packs) throw Error("Richiesta GitHub inattesa");
    files++;
    return route.continue();
  });
  if (packs) {
    const worker = books(
      {
        ids: Object.values(packs),
        assets: mediaVersion
          ? manuals
          : {},
        url: "https://ds-test.supabase.co",
        key: "test",
      },
      async (_, { headers }) =>
        Response.json(
          headers.authorization === "Bearer test" ? { id: "owner" } : {},
        ),
    );
    await page.route("**/catalog-data/**", async (route) => {
      const req = route.request();
      if (failures.length && !req.url().includes("/media/"))
        return route.fulfill({ status: failures.shift() });
      if (!req.url().includes("/catalog-data/media/")) files++;
      const response = await worker.fetch(
        new Request(req.url(), { headers: req.headers() }),
        {
          BOOKS: {
            get: async (key, options) => {
              if (!options)
                return {
                  body: readFileSync(
                    ".local/books/" + key.slice("catalog/".length),
                  ),
                };
              if (!archives.has(key.slice(6))) return null;
              const { offset, length } = options.range;
              return {
                body: readFileSync(root + key.slice(6) + ".bin").subarray(
                  offset,
                  offset + length,
                ),
              };
            },
          },
        },
      );
      await route.fulfill({
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body: Buffer.from(await response.arrayBuffer()),
      });
    });
  }
  const invalid = [404, 200];
  await page.route("**/catalog.json", (route) =>
    invalid.length
      ? route.fulfill({
          status: invalid.shift(),
          contentType: "text/html",
          body: "<html>Access</html>",
        })
      : route.continue(),
  );
  await page.goto("http://127.0.0.1:5196/access");
  await page.locator(".adventures button").first().click({ timeout: 8000 });
  const panel = page.locator(".catalog");
  async function open() {
    await page.locator("#catalogo > summary").click();
    if (!files) {
      for (let i = 0; i < 2; i++) {
        await expect(panel.getByRole("status")).toContainText(
          "Ricerca non disponibile",
        );
        await panel.getByRole("button", { name: "Riprova" }).click();
      }
    }
    await expect(panel.getByRole("status")).toContainText(
      mediaVersion ? "4849 voci" : "3450 voci",
    );
    await panel
      .getByRole("combobox", { name: "Categoria", exact: true })
      .selectOption("subclass");
    await expect(panel.getByRole("status")).toContainText(
      mediaVersion ? "76 voci" : "48 voci",
    );
    await panel.getByLabel("Cerca per nome").fill("Berserker");
    await expect(panel.getByRole("status")).toContainText("1 voce");
    while (failures.length) {
      await panel.getByText("Leggi la voce").click();
      await expect(panel.getByRole("alert")).toContainText(
        "Voce non disponibile",
      );
      await panel.getByText("Leggi la voce").click();
    }
    await panel.getByText("Leggi la voce").click();
    await expect(panel.locator(".catalog-reading h4").first()).toContainText(
      "Livello 3",
      { timeout: 30000 },
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(360);
  }
  await open();
  await page.locator("#catalogo > summary").click();
  await expect(panel).toHaveCount(0);
  await open();
  expect(files).toBe(1);
  if (mediaVersion) {
    await panel.getByRole("button", { name: "Azzera filtri" }).click();
    const search = panel.getByLabel("Cerca per nome");
    await search.fill("Goblin");
    await expect(panel.locator(".catalog-group")).toHaveText([
      "Mostri (7)",
      "Carte (2)",
      "Lingue (1)",
    ]);
    for (const [name, n] of [
      ["Mostri", 7],
      ["Carte", 2],
      ["Lingue", 1],
    ])
      await expect(
        panel.getByRole("list", { name }).locator(":scope > li"),
      ).toHaveCount(n);
    await expect(
      panel.getByRole("button", { name: "Esporta risultati (10)" }),
    ).toBeVisible();
    await search.fill("Wolf");
    await panel
      .locator('summary[aria-label="Leggi Wolf"]')
      .scrollIntoViewIfNeeded();
    const wolf = panel.getByRole("img", { name: "Token di Wolf", exact: true });
    await expect(wolf).toBeVisible({ timeout: 15000 });
    await expect
      .poll(() => wolf.evaluate((img) => img.naturalWidth))
      .toBeGreaterThan(0);
    await panel.locator('summary[aria-label="Leggi Wolf"]').click();
    await expect(
      panel.getByText("Immagine · Wolf", { exact: true }),
    ).toBeVisible();
    await panel.getByLabel("Cerca per nome").fill("Summon Beast");
    await panel.locator('summary[aria-label="Leggi Summon Beast"]').click();
    for (const form of ["Air", "Land", "Water"])
      await expect(
        panel.getByText("Token · Bestial Spirit (" + form + ")", {
          exact: true,
        }),
      ).toBeVisible();
    await panel.getByRole("button", { name: "Azzera filtri" }).click();
  }
  await panel
    .getByRole("combobox", { name: "Categoria", exact: true })
    .selectOption("class");
  await panel.getByLabel("Cerca per nome").fill("Warlock");
  await expect(panel.getByRole("status")).toContainText("1 voce");
  await panel.getByText("Leggi la voce").click();
  const invocations = panel
    .locator("section")
    .filter({
      has: page.getByRole("heading", { name: /Eldritch Invocation Options/ }),
    })
    .last();
  await expect(invocations.locator(".catalog-option")).toHaveCount(28, {
    timeout: 30000,
  });
  await expect(invocations).not.toContainText(
    /refOptionalfeature|preserve|\|XPHB|Call of the Void|Curse of Corruption/,
  );
  const blast = invocations
    .locator(".catalog-option")
    .filter({ hasText: "Agonizing Blast" });
  await expect(blast).toContainText("Livello 2");
  await blast.locator("summary").click();
  await expect(blast).toContainText("Charisma", { timeout: 30000 });
  const dialog = page.getByRole("dialog", { name: "Dettagli incantesimo" });
  for (const [option, spell, stat] of [
    ["Armor of Shadows", "Mage Armor", "8 ore"],
    ["Ascendant Step", "Levitate", "Concentrazione"],
  ]) {
    const item = invocations
      .locator(".catalog-option")
      .filter({ hasText: option });
    await item.locator("summary").click();
    await item.getByRole("button", { name: spell, exact: true }).click();
    await expect(dialog).toContainText(stat, { timeout: 30000 });
    await expect(dialog).toContainText("Componenti");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  }
  const spells = panel.locator(".class-spells");
  await spells.getByText("Trucchetti (12)").click();
  await spells.getByRole("button", { name: "Eldritch Blast" }).click();
  await expect(dialog).toContainText("Cantrip Upgrade");
  await expect(dialog).toContainText("120 ft");
  await dialog.getByRole("button", { name: "Chiudi" }).click();
  async function patrons() {
    const choices = panel.locator(".subclass-options");
    await expect(choices.locator(":scope > details")).toHaveCount(
      mediaVersion ? 6 : 4,
    );
    await choices.getByText("Fiend Patron", { exact: true }).click();
    await expect(choices).toContainText("Dark One's Blessing");
    await expect(choices).toContainText("Hurl Through Hell");
    await expect(
      choices.locator("summary").filter({ hasText: "Dark One's Blessing" }),
    ).toHaveCount(0);
    await expect(
      choices.getByRole("button", { name: "Fireball" }).first(),
    ).toBeVisible();
  }
  await patrons();
  await panel
    .getByRole("combobox", { name: "Categoria", exact: true })
    .selectOption("classFeature");
  await panel.getByLabel("Cerca per nome").fill("Warlock Subclass");
  await expect(panel.getByRole("status")).toContainText("1 voce");
  await panel.getByText("Leggi la voce").click();
  await patrons();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  await panel.getByRole("button", { name: "Azzera filtri" }).click();
  await panel
    .getByRole("combobox", { name: "Manuale", exact: true })
    .selectOption("XMM");
  await expect(panel.getByRole("status")).toContainText(
    mediaVersion ? "564 voci" : "563 voci",
  );
  await panel.getByText("Leggi la voce").first().click();
  await expect(panel.locator(".catalog-reading").first()).toBeVisible({
    timeout: 30000,
  });
  const index = await (
    await page.request.get("http://127.0.0.1:5196/catalog.json")
  ).json();
  await panel.getByRole("button", { name: "Azzera filtri" }).click();
  await panel
    .getByRole("combobox", { name: "Categoria", exact: true })
    .selectOption("class");
  await expect(panel.getByRole("status")).toContainText(
    mediaVersion ? "13 voci" : "12 voci",
  );
  let count = 0;
  for (const cls of index.rows.filter((r) => r.category === "class")) {
    const summary = panel.locator(
      'summary[aria-label="Leggi ' + cls.label + '"]',
    );
    await summary.click();
    const subs = panel.locator(".subclass-options > details");
    await expect(subs).toHaveCount(
      index.rows.filter(
        (r) => r.category === "subclass" && r.className === cls.label,
      ).length,
      { timeout: 20000 },
    );
    const spells = index.rows.filter((r) => r.classes?.includes(cls.label));
    await expect(panel.locator(".class-spells button")).toHaveCount(
      spells.length,
    );
    for (const sub of await subs.all()) {
      await sub.locator(":scope > summary").click();
      await expect(sub.locator(".catalog-reading h4").first()).toBeAttached({
        timeout: 20000,
      });
      count++;
      await sub.locator(":scope > summary").click();
    }
    await summary.click();
    await expect(subs).toHaveCount(0);
  }
  console.log("OK classi e sottoclassi", count);
  const sheetSpells = index.rows.filter((row) => row.category === "spell");
  expect(sheetSpells).toHaveLength(446);
  expect(sheetSpells.every((row) => row.sheetClasses?.length > 0)).toBe(true);
  expect(
    sheetSpells.find((row) => row.label === "Magic Missile").sheetClasses,
  ).not.toContain("Druid");
  const categories = new Set(index.rows.map((r) => r.category));
  expect(count).toBe(mediaVersion ? 76 : 48);
  expect(categories.size).toBe(mediaVersion ? 48 : 45);
  const examples = {
    monster: "Adult Black Dragon",
    item: "Black Dragon Scale Mail",
    baseitem: "Lance",
    magicItems: "By Level - Levels 1-4",
    background: "Acolyte",
    deck: "Deck of Many Things (13 Cards)",
  };
  for (const category of categories) {
    const example = examples[category] ?? "";
    await panel.getByLabel("Cerca per nome").fill(example);
    await panel
      .getByRole("combobox", { name: "Categoria", exact: true })
      .selectOption(category);
    const rows = index.rows.filter(
      (r) => r.category === category && r.label.includes(example),
    );
    await expect(panel.getByRole("status")).toContainText(rows.length + " voc");
    const button = panel.getByText("Leggi la voce", { exact: true }).first();
    await button.click();
    const body = panel.locator(".catalog-reading").first();
    await expect(body, category).toBeVisible({ timeout: 30000 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      category,
    ).toBeLessThanOrEqual(360);
    if (category === "monster") {
      await expect(body).toContainText("Azioni leggendarie");
      await expect(body).toContainText("195 (17d12 + 85)");
      await body
        .getByRole("button", { name: "Adult Black Dragon", exact: true })
        .or(body.getByRole("button", { name: "Black Dragon", exact: true }))
        .first()
        .click();
      const region = page.getByRole("dialog", { name: "Dettagli voce" });
      await expect(region).toContainText("Effetti regionali");
      await region.getByRole("button", { name: "Chiudi" }).click();
    }
    if (category === "gallery") {
      await body.locator(".catalog-art summary").first().click();
      await expect(body.locator(".catalog-art img").first()).toBeVisible();
    }
    if (category === "item") await expect(body).toContainText("acid damage");
    if (category === "baseitem")
      await expect(body).toContainText("Two-Handed (unless mounted)");
    if (category === "magicItems")
      await expect(
        body.getByRole("cell", { name: "uncommon", exact: true }),
      ).toBeVisible();
    if (category === "background")
      await expect(
        body.getByRole("button", { name: "Magic Initiate" }),
      ).toBeVisible();
  }
  console.log("OK categorie su schermo da 360 px", categories.size);
  expect(rpc).toBe(0);
  await expect(page.getByText("Mostra catalogo della campagna")).toHaveCount(0);
  console.log(
    "OK anteprima, sottoclasse, cache, XMM e nessuna RPC del compendio",
  );
  if (packs) {
    await page.getByRole("button", { name: "Le mie campagne" }).click();
    await page.getByRole("tab", { name: "Mappe" }).click();
    const maps = page.locator(".library-maps");
    await expect(maps.getByRole("status").first()).toHaveText("249 mappe");
    await maps.getByLabel("Manuale").selectOption("XDMG");
    await expect(maps.getByRole("status").first()).toHaveText("19 mappe");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(360);
    console.log("OK mappe dei manuali");
    await page.getByRole("tab", { name: "Campagne" }).click();
    await page.locator(".adventures button").first().click();
    await page.getByText("Schede personaggio", { exact: true }).click();
    const drawing = performance.now();
    await page.getByRole("button", { name: "Personaggio casuale" }).click();
    const drawn = page.getByRole("dialog", { name: "Nuovo personaggio" });
    await expect(
      drawn.getByRole("heading", { name: "Riepilogo e scheda" }),
    ).toBeVisible({ timeout: 30000 });
    console.log(
      "Personaggio casuale in",
      Math.round(performance.now() - drawing),
      "ms",
    );
    const continues = drawn.getByRole("button", {
      name: "Continua",
      exact: true,
    });
    const complete = async () => {
      await expect(
        drawn.getByRole("heading", { name: "Riepilogo e scheda" }),
      ).toBeVisible();
      await expect(drawn.locator(".review-missing")).toHaveCount(0);
    };
    await complete();
    const again = drawn.getByRole("button", { name: "Genera un altro" });
    await again.click();
    await expect(again).toBeEnabled({ timeout: 30000 });
    await complete();
    // The draft goes on as if it had been made by hand, step after step.
    await drawn.getByRole("button", { name: "Vai a Classe" }).click();
    for (let i = 0; i < 9 && (await continues.count()); i++)
      await continues.click();
    await complete();
    expect(
      await drawn.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    await drawn.getByRole("button", { name: "Salva scheda" }).click();
    await page.getByRole("button", { name: "Chiudi scheda" }).click();
    expect(saved.data.abilities.base).toHaveLength(6);
    expect(saved.data.fields.Nome).toBeTruthy();
    expect(saved.data.fields.PF).toBe(saved.data.fields["PF massimi"]);
    expect(saved.data.fields["Armi impugnate"]).toBeTruthy();
    console.log("OK personaggio casuale salvato", saved.data.fields.Classe);
    await page
      .getByRole("button", { name: "Nuova scheda", exact: true })
      .click();
    const dialog = page.getByRole("dialog");

    const picker = dialog.locator(".sheet-library").first();
    const next = () =>
      dialog.getByRole("button", { name: "Continua", exact: true }).click();
    const menu = (name) => dialog.getByRole("combobox", { name, exact: true });
    async function add(label) {
      await picker.getByRole("searchbox").fill(label);
      await picker
        .getByRole("button", { name: "Aggiungi " + label, exact: true })
        .click();
      await expect(
        picker.getByRole("button", { name: "Scollega " + label, exact: true }),
      ).toBeVisible();
    }
    async function countChoices(name,count) {
      await expect(menu(name)).toHaveCount(1);
      await expect(
        menu(name).locator('option:not([value=""]):not([value="manual"])'),
      ).toHaveCount(count);
    }
    const globalMode = menu("Modalità scheda");
    const choose = async (name, label) => {
      await menu(name).selectOption({ label });
      await expect(
        picker.getByLabel("Leggi " + label, { exact: true }),
      ).toBeVisible();
      await expect(
        dialog.getByText("Caricamento delle regole selezionate…"),
      ).toHaveCount(0);
    };
    const beforeRules = files,
      startRules = performance.now();
    await countChoices("Classe",13);
    await choose("Classe", "Druid");
    await next();
    await countChoices("Specie",19);
    await choose("Specie", "Elf");
    await menu("Opzione · Elf").selectOption("High Elf");
    await next();
    await countChoices("Background",65);
    await countChoices("Talento",0);
    await expect(globalMode).toHaveCount(0);
    await expect(menu("Background").locator('option[value="manual"]')).toHaveCount(0);
    await choose("Background", "Soldier");
    await expect(menu("Talento").locator("option:checked")).toHaveText(
      "Savage Attacker",
    );
    await expect(menu("Talento")).toBeDisabled();
    await choose("Background","Guard");
    await expect(menu("Talento").locator("option:checked")).toHaveText("Alert");
    await choose("Background","Soldier");

    console.log(
      "Regole druido con cache del lettore",
      files - beforeRules,
      "download,",
      Math.round(performance.now() - startRules),
      "ms incluse le selezioni",
    );
    await next();
    await next();
    await expect(menu("Competenza Atletica")).toHaveCount(0);
    await next();
    await menu("Ordine").selectOption("Magician");
    await next();
    await expect(
      dialog.getByText("Trucchetti 0/3", { exact: true }),
    ).toBeVisible();
    await picker.getByText(/Magie concesse/).click();
    await expect(picker.getByText(/Speak with Animals · Druid/i)).toBeVisible();
    for (const label of ["Fireball", "Magic Missile", "Cure Wounds"]) {
      await picker.getByRole("searchbox").fill(label);
      await expect(picker.getByRole("status")).toHaveText(
        "Nessuna voce trovata",
      );
    }
    await expect(dialog.getByLabel("Prepara dal grimorio")).toHaveCount(0);
    await expect(dialog.getByRole("listitem").filter({hasText:"speak with animals"})).toBeVisible();
    await next();
    await expect(dialog.getByRole("searchbox")).toHaveCount(0);
    await expect(dialog.getByLabel("Scudo",{exact:true})).toHaveCount(0);
    await dialog.getByRole("button", { name: "Annulla", exact: true }).click();
    await page
      .getByRole("button", { name: "Nuova scheda", exact: true })
      .click();

    await choose("Classe","Fighter");
    await next();
    await choose("Specie","Dwarf");
    await next();
    await choose("Background","Soldier");
    await next();
    await expect(dialog.getByText("Livello 1 · Passaggio 4 di 9")).toBeVisible();
    await next();
    await expect(menu("Competenza Arcano")).toHaveCount(0);
    await menu("Competenza Percezione").selectOption("1");
    await menu("Competenza Acrobazia").selectOption("1");
    await expect(menu("Competenza Storia")).toHaveCount(0);
    const gaming=menu("Strumento 1 · Soldier");
    await expect(gaming.locator("option")).toHaveCount(5);
    await gaming.selectOption({label:"Dice Set"});
    await menu("Lingua 1").selectOption("Elfico");
    await menu("Lingua 2").selectOption("Nanico");
    await next();
    for(const [i,name] of ["Dagger","Longbow","Greatsword"].entries())
      await menu("Maestria nelle armi "+(i+1)).selectOption({label:name});
    await expect(menu("Talento di origine aggiuntivo")).toHaveCount(0);
    await menu("Stile di combattimento").selectOption({label:"Archery"});
    await expect(menu("Stile di combattimento")).toBeDisabled();
    await next();
    await expect(dialog.getByRole("heading",{name:"Equipaggiamento"})).toBeVisible();
    for(const name of ["Dotazione classe","Dotazione background"])
      await dialog.getByRole("group",{name,exact:true}).getByRole("radio").first().check();
    await expect(dialog.getByRole("button",{name:/Applica dotazioni/})).toHaveCount(0);
    await expect(dialog.getByText("Dotazioni applicate")).toBeVisible();
    await expect(dialog.getByLabel("Oro",{exact:true})).toHaveCount(0);
    await expect(dialog.getByText(/Dice Set.*18 mo/s)).toBeVisible();
    await dialog.getByRole("button",{name:"Vai a Competenze",exact:true}).click();
    await expect(gaming).toHaveValue("Dice Set");
    await dialog.getByRole("button",{name:"Vai a Equipaggiamento",exact:true}).click();
    await expect(dialog.getByText("Dotazioni applicate")).toBeVisible();
    await next();
    await dialog.getByLabel("Nome",{exact:true}).fill("Brina");
    await next();
    await expect(dialog.locator(".review-missing")).toHaveCount(0);
    await dialog.getByRole("button", { name: "Annulla", exact: true }).click();
    // The Wayfarer owns a gaming set without being trained in it.
    await page.getByRole("button", { name: "Nuova scheda", exact: true }).click();
    await choose("Classe", "Rogue");
    await next();
    await choose("Specie", "Dwarf");
    await next();
    await choose("Background", "Wayfarer");
    for (let i = 0; i < 5; i++) {
      await next();
      if (
        await dialog.getByRole("group", { name: "Dotazione background" }).count()
      )
        break;
    }
    const wayfarer = dialog.getByRole("group", { name: "Dotazione background" });
    await dialog
      .getByRole("group", { name: "Dotazione classe" })
      .getByRole("radio")
      .first()
      .check();
    await wayfarer.getByRole("radio").first().check();
    await expect(dialog.getByText("Dotazioni applicate")).toBeVisible();
    await expect(menu("Oggetto a scelta").locator("option")).toHaveCount(4);
    await menu("Oggetto a scelta").selectOption("Playing Cards");
    await expect(dialog.getByText(/Playing Cards[^/]* mo ·/)).toBeVisible();
    await expect(dialog.getByText("Dotazioni applicate")).toBeVisible();
    await dialog.getByRole("button", { name: "Annulla", exact: true }).click();
    await page.getByRole("button",{name:"Nuova scheda",exact:true}).click();
    await choose("Classe","Wizard");
    await expect(menu("Sottoclasse")).toHaveCount(0);
    await next();
    await choose("Specie","Changeling");
    await choose("Specie","Human");
    await next();

    await choose("Background","Archaeologist");
    await expect(menu("Talento").locator("option:checked")).toHaveText("Skilled");
    await expect(
      menu("Talento")
        .locator("option")
        .filter({ hasText: "Great Weapon Master" }),
    ).toHaveCount(0);
    await expect(
      menu("Talento").getByRole("option", { name: "Archery" }),
    ).toHaveCount(0);
    await expect
      .poll(() => dialog.evaluate((el) => el.scrollWidth - el.clientWidth))
      .toBeLessThanOrEqual(1);
    await next();
    await expect(dialog.getByLabel("Base Intelligenza")).toHaveValue("15");
    await expect(dialog.getByLabel("Totale Intelligenza")).toHaveText("16");
    await dialog.getByRole("button", { name: "Acquisto a punti" }).click();
    await expect(dialog.getByText("27 punti rimasti su 27")).toBeVisible();
    await dialog
      .getByLabel("Distribuzione dei bonus")
      .selectOption({ label: "+2 Intelligenza e +1 Saggezza" });
    await expect(dialog.getByLabel("Totale Intelligenza")).toHaveText("10");
    await dialog.getByRole("button", { name: "Serie standard" }).click();
    await expect(dialog.getByLabel("Totale Intelligenza")).toHaveText("17");
    await dialog
      .getByLabel("Distribuzione dei bonus")
      .selectOption({ index: 0 });
    await next();
    const skilled=menu("Strumento 1 · Skilled");
    await expect(skilled.getByRole("option",{name:"Dice Set",exact:true})).toHaveCount(1);
    await expect(skilled.getByRole("option",{name:"Lute",exact:true})).toHaveCount(1);
    await skilled.selectOption({label:"Lute"});
    for(const name of ["Arcano","Natura","Furtività","Inganno","Persuasione"])await menu("Competenza "+name).selectOption("1");
    await menu("Lingua 1").selectOption("Elfico");
    await menu("Lingua 2").selectOption("Nanico");
    await next();
    const extra=menu("Talento di origine aggiuntivo");
    await expect(extra.getByRole("option",{name:"Great Weapon Master"})).toHaveCount(0);
    await expect(menu("Stile di combattimento")).toHaveCount(0);
    await extra.selectOption({label:"Tough"});
    await expect(picker.getByText(/talento di origine aggiuntivo · 1 di 1/)).toBeVisible();
    await next();
    await expect(dialog.getByRole("searchbox")).toHaveCount(1);
    await expect(menu("Modalità scheda")).toHaveCount(0);
    await expect(dialog.getByLabel("Prepara dal grimorio")).toHaveCount(0);
    for(const spell of ["Fire Bolt","Mage Hand","Ray of Frost","Magic Missile","Shield","Mage Armor","Sleep","Thunderwave","Detect Magic"])await add(spell);
    await next();
    for(const name of ["Dotazione classe","Dotazione background"])
      await dialog.getByRole("group",{name,exact:true}).getByRole("radio").last().check();
    await expect(dialog.getByRole("button",{name:/Applica dotazioni/})).toHaveCount(0);
    await expect(dialog.getByText("Dotazioni applicate")).toBeVisible();
    await next();
    await dialog.getByLabel("Nome", { exact: true }).fill("Olmo");
    await next();
    await dialog.getByRole("button", { name: "Salva scheda" }).click();
    await page.getByRole("button", { name: "Chiudi scheda" }).click();
    await page.getByRole("button",{name:"Modifica Olmo"}).click();
    expect(legacyPickers).toEqual([]);
    expect(saved.data.library).toHaveLength(14);
    expect(saved.data.fields.Sottoclasse).toBeUndefined();
    await expect(
      page
        .getByRole("combobox", { name: "Background", exact: true })
        .locator("option:checked"),
    ).toHaveText("Archaeologist");
    expect(saved.data.fields).toMatchObject({
      Talento: "Skilled",
      "PF massimi":"9", Velocità:"30",
      "Talenti aggiuntivi": "Tough",
      "Armatura indossata": "",
      "Modalità magia": "Guidata",
      "Competenza · Storia": "1",

    });
    expect(saved.data.fields.Equipaggiamento).toBe("");
    expect(saved.data.fields.Strumenti).toContain("Lute");
    expect(saved.data.fields["Incantesimo preparato · righe"]).toBeUndefined();
    await page.locator("details > summary").getByText("Magia e slot",{exact:true}).filter({visible:true}).last().click();
    await page.getByLabel("Prepara dal grimorio").selectOption({label:"Magic Missile"});
    await page.getByText("Anteprima della scheda", { exact: true }).click();
    const leaves = page.locator(".sheet-preview");
    await leaves.getByRole("tab", { name: "Magia" }).click();
    await expect(
      leaves
        .getByRole("row")
        .filter({ hasText: "Magic Missile" })
        .getByRole("cell")
        .nth(3),
    ).toHaveText("120 ft");
    await leaves.getByRole("tab", { name: "Capacità" }).click();
    await leaves
      .getByRole("button", { name: "Arcane Recovery", exact: true })
      .click();
    const voice = page.getByRole("dialog", { name: "Dettagli voce" });
    await expect(voice.locator(".catalog-reading")).toBeVisible();
    await voice.getByRole("button", { name: "Chiudi", exact: true }).click();
    const rules = leaves.locator(".sheet-library");
    await rules.locator(":scope > summary").click();
    await rules.getByLabel("Leggi Magic Missile").click();
    await expect(rules.locator(".catalog-reading")).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(360);
    const subclass = page.getByRole("combobox", {
      name: "Sottoclasse",
      exact: true,
    });
    const editMode = page.getByLabel("Modalità scheda");
    await editMode.selectOption("Libera");
    await expect(
      subclass.locator("option").filter({ hasText: "Berserker" }),
    ).toHaveCount(1);
    await editMode.selectOption("Guidata");
    await expect(subclass).toHaveCount(0);
    await page.getByRole("button", { name: "Avanza al livello 2" }).click();
    await expect(subclass).toHaveCount(0);
    await page.getByRole("button", { name: "Avanza al livello 3" }).click();
    await expect(subclass).toBeVisible();
    await expect(
      page.getByLabel("Livello magia", { exact: true }).locator("option"),
    ).toHaveCount(4);
    await expect(
      page.getByText(
        /Trucchetti di classe 3 · Preparati 6 · Livello massimo 2/,
      ),
    ).toBeAttached();
    await expect(
      subclass.locator("option").filter({ hasText: "Berserker" }),
    ).toHaveCount(0);
    await subclass.selectOption({ label: "Bladesinger" });
    await expect(subclass.locator("option:checked")).toHaveText("Bladesinger");
    console.log(
      "OK talenti di origine e sottoclasse del mago ai livelli 1, 2 e 3",
    );
    console.log("OK scheda dai manuali R2, salvataggio, riapertura e lettura");
  }
} finally {
  await browser.close();
  await server.close();
}
