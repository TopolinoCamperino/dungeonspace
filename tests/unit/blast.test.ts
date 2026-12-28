import { expect, test } from "vitest";
import { areaOf, blastOf } from "../../packages/domain/creature";
import { blastsOf } from "../../apps/web/board-area";

test("le aree si leggono in inglese e in italiano", () => {
  for (const [text, shape, length, width] of [
    [
      "each creature in a 60-foot {@variantrule Cone [Area of Effect]|XPHB|Cone}",
      "Cono",
      12,
    ],
    ["a 20-foot-radius {@variantrule Sphere} centered on", "Sfera", 4],
    ["in a 90-foot-long, 5-foot-wide Line", "Linea", 18, 1],
    ["un cono di 15 ft davanti a sé", "Cono", 3],
    ["a 5-foot Emanation", "Emanazione", 1],
    ["a 10-foot-radius Cylinder", "Cilindro", 2],
    ["raggio di 20 piedi", "Sfera", 4],
  ] as const)
    expect(areaOf(text)).toEqual({ shape, length, ...(width && { width }) });
  expect(areaOf("a 10-foot-radius, 40-foot-high Cylinder")).toEqual({
    shape: "Cilindro",
    length: 2,
    height: 8,
  });
  expect(areaOf("reach 5 ft., one target")).toEqual({});
});

test("solo le azioni con salvezza e danni colpiscono un’area", () => {
  const breath = {
    name: "Soffio",
    save: { ability: "Destrezza", dc: 15 },
    rolls: [{ formula: "8d6", type: "fuoco", save: true as const }],
    text: ["un cono di 30 ft. Metà danno se riesce"],
  };
  expect(blastOf(breath)).toEqual({
    label: "Soffio",
    formula: "8d6",
    type: "fuoco",
    ability: "Destrezza",
    dc: 15,
    half: true,
    shape: "Cono",
    length: 6,
  });
  expect(blastOf({ ...breath, text: "Nessun danno" })?.half).toBe(false);
  expect(blastOf({ ...breath, hit: 5 })).toBeNull();
  expect(blastOf({ ...breath, rolls: [] })).toBeNull();
});

test("dalla scheda i trucchetti con una CD", () => {
  const row = (n: number, hit: string, damage: string) => ({
    [`Arma o trucchetto ${n} · Nome`]: "Voce " + n,
    [`Arma o trucchetto ${n} · Bonus o CD`]: hit,
    [`Arma o trucchetto ${n} · Danno e tipo`]: damage,
  });
  expect(
    blastsOf({
      "Arma o trucchetto · righe": "3",
      ...row(1, "+5", "1d8 perforanti"),
      ...row(2, "CD 14 Costituzione", "1d12 veleno"),
      ...row(3, "CD 13", "1d6"),
    }),
  ).toEqual([
    {
      label: "Voce 2",
      formula: "1d12",
      type: "veleno",
      ability: "Costituzione",
      dc: 14,
      half: false,
    },
    {
      label: "Voce 3",
      formula: "1d6",
      ability: "Destrezza",
      dc: 13,
      half: false,
    },
  ]);
});
