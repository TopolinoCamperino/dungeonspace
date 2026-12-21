import { test, expect } from "@playwright/test";

test("il compendio filtra, cambia pagina ed esporta tutte le voci autorizzate", async ({
  page,
}) => {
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
  const rows = Array.from({ length: 127 }, (_, i) => ({
    source: "XPHB",
    version: "a".repeat(40),
    entry: "spell-" + i,
    category: "spell",
    edition: 2024,
    label: "Lume " + String(i + 1).padStart(3, "0"),
    description: "Livello 1 · p. " + (i + 1),
  }));
  const data: ((typeof rows)[number] & {
    details?: import("../../apps/web/compendium-card").CardData;
  })[] = [
    ...rows,
    {
      ...rows[0],
      source: "XMM",
      entry: "monster-1",
      category: "monster",
      label: "Vedetta",
      description:
        "GS 1\nSRD 5.2.1 · p. 364\nThis work includes material from the System Reference Document 5.2.1. https\\://www\\.dndbeyond.com/srd.",
      details: {
        page: 364,
        subtitle: "Medium Beast",
        fields: [["AC", "12"]],
        abilities: [["Str", "14", "+2", "+2"]],
        sections: [{ heading: "Actions", paragraphs: ["Attacco di prova."] }],
      },
    },
  ];
  let fail = false;
  await page.route("https://ds-test.supabase.co/**", (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    if (path.endsWith("/campaigns"))
      return route.fulfill({
        json: [{ id: "room", name: "Il pozzo", owner_id: "owner" }],
      });
    if (!path.endsWith("/compendium_page")) return route.fulfill({ json: [] });
    if (fail) return route.fulfill({ status: 403, json: { message: "test" } });
    const { book, kind, query, page, download } = req.postDataJSON();
    const matches = data.filter(
      (r) =>
        (!book || r.source === book) &&
        (!kind || r.category === kind) &&
        r.label.includes(query),
    );
    return route.fulfill({
      json: {
        total: matches.length,
        size: 25,
        books: ["XPHB", "XMM"],
        kinds: [...new Set(data.map((r) => r.category))],
        rows: download ? matches : matches.slice((page - 1) * 25, page * 25),
      },
    });
  });
  await page.goto("/access");
  await page.locator(".adventures button").first().click();
  await page
    .locator("summary")
    .filter({ hasText: /^Compendio$/ })
    .click();
  const panel = page.locator(".catalog"),
    status = panel.getByRole("status");
  await expect(status).toHaveText("128 voci · Pagina 1 di 6");
  await panel.getByRole("button", { name: "Successiva" }).click();
  await expect(status).toHaveText("128 voci · Pagina 2 di 6");
  await expect(panel.locator("li").first()).toContainText("Lume 026");
  await panel.getByLabel("Vai alla pagina").selectOption("6");
  await expect(status).toHaveText("128 voci · Pagina 6 di 6");
  await expect(panel.locator("li")).toHaveCount(3);
  await expect(
    panel.getByRole("button", { name: "Successiva" }),
  ).toBeDisabled();
  await panel
    .getByRole("combobox", { name: "Manuale", exact: true })
    .selectOption("XPHB");
  await expect(status).toHaveText("127 voci · Pagina 1 di 6");
  await panel.getByRole("button", { name: "Successiva" }).click();
  await expect(status).toHaveText("127 voci · Pagina 2 di 6");
  const downloaded = page.waitForEvent("download");
  await panel.getByRole("button", { name: /Esporta risultati/ }).click();
  const stream = await (await downloaded).createReadStream();
  let raw = "";
  for await (const chunk of stream) raw += chunk;
  expect(JSON.parse(raw)).toEqual(rows);
  await panel
    .getByRole("combobox", { name: "Categoria", exact: true })
    .selectOption("monster");
  await expect(status).toContainText("Nessuna corrispondenza");
  await expect(panel.getByRole("button", { name: /Esporta/ })).toHaveCount(0);
  await panel.getByRole("button", { name: "Azzera filtri" }).click();
  await panel.getByLabel("Cerca per nome").fill("Vedetta");
  await expect(status).toHaveText("1 voce · Pagina 1 di 1");
  await expect(
    panel.getByText("This work includes material", { exact: false }),
  ).toBeHidden();
  await panel.getByText("Vedetta", { exact: true }).click();
  await expect(panel.getByText("Classe Armatura")).toBeVisible();
  await expect(
    panel.getByRole("table", { name: "Caratteristiche" }),
  ).toContainText("Forza");
  await expect(panel.getByRole("heading", { name: "Azioni" })).toBeVisible();
  await expect(
    panel.getByRole("link", { name: "SRD 5.2.1 · p. 364" }),
  ).toHaveAttribute("href", /#page=364$/);
  await expect(panel.getByText("Fonti e licenze")).toHaveCount(0);
  const footer = page.locator("footer.project-credits");
  await footer.getByText("Fonti e licenze").click();
  await expect(page.getByText(/This work includes material/)).toHaveCount(1);
  await expect(
    footer.getByRole("link", { name: "https://www.dndbeyond.com/srd" }),
  ).toBeVisible();
  await expect(
    footer.getByRole("link", { name: /creativecommons/ }),
  ).toHaveAttribute(
    "href",
    "https://creativecommons.org/licenses/by/4.0/legalcode",
  );
  const detailedDownload = page.waitForEvent("download");
  await panel.getByRole("button", { name: /Esporta risultati/ }).click();
  let detailedRaw = "";
  for await (const chunk of await (await detailedDownload).createReadStream())
    detailedRaw += chunk;
  expect(JSON.parse(detailedRaw)).toEqual([data.at(-1)]);
  await panel.getByText("XMM · 2024").click();
  await expect(panel.getByText(/monster-1/)).toBeVisible();
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 820 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  fail = true;
  await panel.getByLabel("Cerca per nome").fill("Lume");
  await expect(status).toHaveText("Ricerca non disponibile.");
  fail = false;
  await panel.getByRole("button", { name: "Riprova" }).click();
  await expect(status).toHaveText("127 voci · Pagina 1 di 6");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);

  data.push(
    {
      ...rows[0],
      entry: "class-barbarian-class-1",
      category: "class",
      label: "Barbarian",
      details: {
        page: 28,
        fields: [["Hit Point Die", "D10"]],
        abilities: [],
        sections: [
          { heading: "Level 1: Guardia", paragraphs: ["Regola di prova."] },
          {
            heading: "Barbarian Subclass: Path of the Berserker",
            paragraphs: ["Introduzione SRD di prova."],
          },
          { heading: "Level 3: Frenzy", paragraphs: ["Regola SRD di prova."] },
        ],
        tables: [
          {
            heading: "Progression",
            headers: ["Level", "Proficiency Bonus", "Class Features", "Slot 1"],
            rows: Array.from({ length: 20 }, (_, i) => [
              String(i + 1),
              "+2",
              "Guardia",
              "—",
            ]),
          },
        ],
      },
    },
    {
      ...rows[0],
      entry: "srd-equipment-weapon-prova",
      category: "weapon",
      label: "Lama di prova",
      details: {
        page: 91,
        fields: [
          ["Damage", "1d4"],
          ["Cost", "2 GP"],
        ],
        abilities: [],
        sections: [],
      },
    },
  );
  await panel.getByRole("button", { name: "Azzera filtri" }).click();
  await expect(status).toHaveText("130 voci · Pagina 1 di 6");
  await panel
    .getByRole("combobox", { name: "Categoria", exact: true })
    .selectOption("class");
  await panel.getByText("Barbarian", { exact: true }).click();
  const progression = panel.getByRole("table", {
    name: "Progressione dal livello 1 al 20",
  });
  await expect(progression.getByRole("row")).toHaveCount(21);
  await expect(
    progression.getByRole("rowheader", { name: "20", exact: true }),
  ).toBeVisible();
  await panel.getByText("Capacità e incantesimi della classe").click();
  await expect(
    panel.getByRole("heading", { name: "Level 1: Guardia" }),
  ).toBeVisible();
  const subclasses = panel.locator(".catalog-subclasses");
  await expect(subclasses.locator("summary")).toHaveCount(4);
  const wildHeart = subclasses
    .locator("details")
    .filter({ hasText: "Path of the Wild Heart" });
  await wildHeart.locator("summary").click();
  await expect(wildHeart.getByText("Aspect of the Wilds")).toBeVisible();
  await expect(
    wildHeart.getByRole("link", {
      name: /Manuale del Giocatore 2024 · p\. 55/,
    }),
  ).toHaveAttribute("href", /\/phb-2024\/character-classes$/);
  const berserker = subclasses
    .locator("details")
    .filter({ hasText: "Path of the Berserker" });
  await berserker.locator("summary").click();
  await expect(berserker.getByText("Regola SRD di prova.")).toBeVisible();
  const subclassExport = page.waitForEvent("download");
  await panel.getByRole("button", { name: "Esporta risultati (1)" }).click();
  let subclassRaw = "";
  for await (const chunk of await (await subclassExport).createReadStream())
    subclassRaw += chunk;
  expect(JSON.parse(subclassRaw)[0].subclasses).toHaveLength(4);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);

  await panel
    .getByRole("combobox", { name: "Categoria", exact: true })
    .selectOption({ label: "Armi" });
  await panel.getByText("Lama di prova", { exact: true }).click();
  await expect(panel.getByText("1d4", { exact: true })).toBeVisible();
  await expect(panel.getByText("2 GP", { exact: true })).toBeVisible();
});
