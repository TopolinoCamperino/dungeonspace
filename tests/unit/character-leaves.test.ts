import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { SheetPreview } from "../../apps/web/sheet-preview";
import {
  activation,
  attacksPerAction,
  carrying,
  castingTime,
  entries,
  inventory,
  resources,
  slots,
  spellRows,
} from "../../packages/domain/character-leaves";
import { spellKey } from "../../packages/domain/magic";

test("elenchi, inventario e risorse si leggono dal testo della scheda", () => {
  expect(entries("Ira (2 usi, riposo lungo), Difesa")).toEqual([
    "Ira (2 usi, riposo lungo)",
    "Difesa",
  ]);
  expect(entries("Uno, due\nTre")).toEqual(["Uno, due", "Tre"]);
  expect(entries("")).toEqual([]);
  expect(inventory("Corda × 2 · Zaino · 15 m\n\nTorcia")).toEqual([
    { name: "Corda", quantity: 2, note: "Zaino · 15 m" },
    { name: "Torcia", quantity: 1, note: "" },
  ]);
  expect(resources("Ira 2/3 · riposo lungo\nFortuna\nErrore 5/3")).toEqual([
    { name: "Ira", left: 2, total: 3, note: "riposo lungo" },
    { name: "Fortuna", note: "" },
    { name: "Errore 5/3", note: "" },
  ]);
});

test("valori derivati per attacchi, carico e slot", () => {
  expect(attacksPerAction("Fighter", 11)).toBe(3);
  expect(attacksPerAction("Ranger", 5)).toBe(2);
  expect(attacksPerAction("Mago", 20)).toBe(1);
  expect(carrying({ Forza: "10" })).toBe(150);
  expect(carrying({ Forza: "10" }, "Goliath")).toBe(300);
  expect(carrying({ "Capacità di trasporto (lb)": "90" })).toBe(90);
  const [first, second] = slots({ "Slot 1 totali": "2", "Slot 1 spesi": "3" });
  expect([first.left, first.total, second.total]).toEqual([0, 2, 0]);
});

test("azioni bonus, reazioni e tempi di lancio", () => {
  expect(
    activation("As a {@variantrule Bonus Action|XPHB}, you can hide."),
  ).toEqual({ bonus: true, reaction: false });
  expect(
    activation("you can take a {@variantrule Reaction|XPHB} to move").reaction,
  ).toBe(true);
  expect(activation("The target can't take a Reaction.").reaction).toBe(false);
  expect(
    ["1 azione bonus", "Reazione", "Azione", "10 minuti", "Animare"].map(
      castingTime,
    ),
  ).toEqual(["AB", "Re", "A", "10 minuti", "Animare"]);
});

test("ogni incantesimo compare una volta, con lo stato giusto", () => {
  const known = new Map(
    [
      { label: "Luce", level: 0 },
      { label: "Sonno", level: 1 },
      { label: "Scudo", level: 1 },
    ].map((s) => [spellKey(s.label), s]),
  );
  const list = (Classe: string) =>
    spellRows(
      {
        Classe,
        "Incantesimo preparato · righe": "1",
        "Incantesimo preparato 1 · Nome": "Scudo",
      },
      known,
      new Map([["luce", "Luce"]]),
    ).map(({ label, level, state }) => [label, level, state]);
  expect(list("Mago")).toEqual([
    ["Scudo", 1, "Preparato"],
    ["Luce", 0, "Sempre disponibile"],
    ["Sonno", 1, "Nel libro"],
  ]);
  expect(list("Bardo")[2][2]).toBe("Conosciuto");
});

test("nessun dato scritto sulla scheda va perso nelle pagine", () => {
  const texts = [
    ..."Classe,Sottoclasse,Specie,Background,Talento,Talenti aggiuntivi,Allineamento".split(
      ",",
    ),
    ..."Nome del giocatore,Genere,Età,Altezza (cm),Peso (kg),Occhi,Pelle,Capelli,Fede".split(
      ",",
    ),
    ..."Personalità,Ideali,Legami,Difetti,Storia personale,Alleati e organizzazioni".split(
      ",",
    ),
    ..."Aspetto,Storia e personalità,Tratti della specie,Capacità di classe".split(
      ",",
    ),
    ..."Addestramento armature,Competenza armi,Strumenti,Sintonia 1,Sintonia 2,Sintonia 3".split(
      ",",
    ),
    ..."Abilità,Salvezze,Linguaggi,Tratti e capacità,Equipaggiamento,Attacchi,Incantesimi".split(
      ",",
    ),
    ..."Incantesimi appresi,Slot,Risorse,Condizioni,Riposi,Salvezze contro morte".split(
      ",",
    ),
    ..."Ordine,Stile di combattimento,Maestrie nelle armi,Magie concesse,Sensi,Resistenze,Immunità".split(
      ",",
    ),
    ..."Focus e componenti,Armi impugnate,Caratteristica del talento,Caratteristica della specie".split(
      ",",
    ),
    ..."Opzione · Elf,Armatura indossata,Scudo,Dado vita,Vulnerabilità,Altre velocità".split(
      ",",
    ),
    ..."CD delle capacità,Concentrazione attiva,Durata della concentrazione,Azioni bonus,Reazioni".split(
      ",",
    ),
    ..."Attacchi per azione,Scelte".split(","),
    ..."Nome,Bonus o CD,Danno e tipo,Gittata,Maestria,Note"
      .split(",")
      .map((k) => "Arma o trucchetto 1 · " + k),
    ..."Nome,Origine magia,Tempo di lancio,Gittata,Durata,Componenti,Note"
      .split(",")
      .map((k) => "Incantesimo preparato 1 · " + k),
  ];
  const numbers =
    "Livello,CA,PF,PF massimi,PF temporanei,Velocità,Iniziativa,Percezione passiva,CD incantesimi,Attacco magico,Modificatore magico,Punti esperienza,Rame,Argento,Electrum,Oro,Platino".split(
      ",",
    );
  const value = (i: number) => "Zeta" + (100 + i);
  const html = renderToStaticMarkup(
    createElement(SheetPreview, {
      playable: true,
      fields: {
        Nome: "Olmo",
        Taglia: "Enorme",
        "Caratteristica magica": "Saggezza",
        "Arma o trucchetto · righe": "1",
        "Incantesimo preparato · righe": "1",
        ...Object.fromEntries(texts.map((name, i) => [name, value(i)])),
        ...Object.fromEntries(numbers.map((name, i) => [name, 7001 + i + ""])),
      },
    }),
  );
  expect(texts.filter((_, i) => !html.includes(value(i)))).toEqual([]);
  expect(numbers.filter((_, i) => !html.includes(7001 + i + ""))).toEqual([]);
  expect(html).toContain("Taglia enorme");
});
