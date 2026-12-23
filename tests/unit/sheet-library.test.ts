import { expect, test } from "vitest";
import {
  acceptsSubclass,
  backgroundRule,
  bookRefs,
  importChoice,
  sameEntry,
  wearArmor,
} from "../../packages/domain/sheet-library";
import { splitDescription } from "../../apps/web/catalog-description";

const ref = {
  category: "class",
  entry: "class-1",
  source: "XPHB",
  label: "Wizard",
  revision: "a".repeat(40),
};

test("una sottoclasse segue la classe anche in italiano e non sopravvive al cambio", () => {
  const sub = {
    ...ref,
    category: "subclass",
    entry: "sub-1",
    className: "Wizard",
    label: "Abjurer",
  };
  expect(acceptsSubclass(sub, "Mago")).toBe(true);
  expect(acceptsSubclass(sub, "")).toBe(false);
  expect(acceptsSubclass(sub, "Ranger")).toBe(false);
  const draft = importChoice({ Classe: "Wizard" }, [ref], sub);
  const changed = importChoice(draft.fields, draft.library, {
    ...ref,
    entry: "class-2",
    label: "Fighter",
  });
  expect(changed.fields).toEqual({ Classe: "Fighter" });
  expect(changed.library).toHaveLength(1);
});

test("armi e armature rispettano le note esistenti, i limiti e la scelta di indossarle", () => {
  const weapon = {
    ...ref,
    category: "baseitem",
    itemType: "M|XPHB",
    label: "Dagger",
  };
  const a = importChoice({ Equipaggiamento: "Corda", CA: "13" }, [], weapon, {
    dmg1: "1d4",
    dmgType: "P",
  });
  const b = importChoice(a.fields, a.library, weapon);
  expect(b).toEqual(a);
  expect(b.fields).toMatchObject({
    Equipaggiamento: "Corda\nDagger",
    "Arma o trucchetto 1 · Danno e tipo": "1d4 perforanti",
  });
  const armor = {
    ...weapon,
    entry: "armor",
    itemType: "MA|XPHB",
    label: "Scale Mail",
  };
  const { fields } = importChoice(b.fields, b.library, armor);
  expect(fields.CA).toBe("13");
  expect(
    wearArmor({ ...fields, Scudo: "Sì", Destrezza: "18" }, armor, 14),
  ).toMatchObject({ CA: "18", "Armatura indossata": "Scale Mail" });
  expect(
    importChoice({ "Arma o trucchetto · righe": "50" }, [], weapon).fields[
      "Arma o trucchetto 51 · Nome"
    ],
  ).toBeUndefined();
});

test("i riferimenti conservano la revisione e il livello zero senza includere i testi", () => {
  const spell = { ...ref, category: "spell", level: 0, label: "Luce" };
  const draft = importChoice({}, [], spell, { entries: ["privato"] });
  expect(draft.library).toEqual([spell]);
  expect(sameEntry(spell, { ...spell, revision: "b".repeat(40) })).toBe(false);
  expect(bookRefs([null, {}, spell])).toEqual([spell]);
  expect(bookRefs(undefined)).toEqual([]);
});

test("il background esteso usa solo bonus e competenze riconosciuti", () => {
  const record = {
    ability: [{ choose: { weighted: { from: ["dex", "int", "wis"] } } }],
    skillProficiencies: [{ history: true, survival: true }],
    toolProficiencies: [{ kit: true }],
    feats: [{ "skilled|xphb": true }],
  };
  expect(backgroundRule("Studio", record)).toMatchObject({
    stats: ["Destrezza", "Intelligenza", "Saggezza"],
    skills: ["Storia", "Sopravvivenza"],
    feat: "skilled",
  });
  expect(
    backgroundRule("Studio", {
      ...record,
      skillProficiencies: [{ choose: true }],
    }),
  ).toBeUndefined();
});

test("la descrizione SRD mostra la pagina separata dal testo", () => {
  expect(
    splitDescription(
      "Sintesi\nSRD 5.2.1 · p. 24\nThis work includes material from the System Reference Document 5.2.1",
    ),
  ).toMatchObject({ summary: "Sintesi", page: 24 });
  expect(splitDescription("Voce locale")).toEqual({ summary: "Voce locale" });
});

test("il talento aggiuntivo non sostituisce il talento di origine", () => {
  const origin = { ...ref, category: "feat", label: "Alert", entry: "feat-1" };
  const extra = {
    ...origin,
    label: "Tough",
    entry: "feat-2",
    additionalFeat: true,
  };
  const first = importChoice({ Talento: "Alert" }, [origin], extra);
  const updated = importChoice(first.fields, first.library, {
    ...origin,
    entry: "feat-3",
    label: "Lucky",
  });
  expect(updated.fields).toMatchObject({
    Talento: "Lucky",
    "Talenti aggiuntivi": "Tough",
  });
  expect(updated.library.map((r) => r.label)).toEqual(["Tough", "Lucky"]);
});
