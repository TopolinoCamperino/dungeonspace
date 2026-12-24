import { test, expect } from "vitest";
import {
  equipment,
  itemFacts,
  kits,
  coins,
  traits,
} from "../../packages/domain/level-one";

test("dotazioni di classe e background conservano quantità e denaro", () => {
  const data = [
    {
      A: [{ item: "spear|xphb", quantity: 2 }, { value: 1450 }],
      B: [{ value: 5000 }],
    },
  ];
  expect(kits({ defaultData: data })).toEqual(kits(data));
  expect(kits(data)[0].items).toEqual([{ name: "spear", quantity: 2 }]);
  expect(coins(kits(data)[0].copper - 123)).toEqual({
    Oro: "13",
    Argento: "2",
    Rame: "7",
  });
});

test("l'arma accurata usa il modificatore migliore e la competenza solo per colpire", () => {
  const dagger = itemFacts(
    {
      category: "baseitem",
      itemType: "M|XPHB",
      label: "Dagger",
      entry: "1",
      revision: "a",
      source: "XPHB",
    },
    { weight: 1, dmg1: "1d4", dmgType: "P", property: ["F|XPHB"] },
  );
  const fields = {
    Forza: "8",
    Destrezza: "16",
    Equipaggiamento: "Dagger × 2",
    "Arma o trucchetto · righe": "1",
    "Arma o trucchetto 1 · Nome": "Dagger",
  };
  expect(
    equipment(fields, [{ ...dagger, quantity: 2 }], () => true),
  ).toMatchObject({
    "Peso trasportato (lb)": "2",
    "Arma o trucchetto 1 · Bonus o CD": "+5",
    "Arma o trucchetto 1 · Danno e tipo": "1d4+3 perforanti",
  });
  expect(
    equipment(fields, [dagger], () => false)[
      "Arma o trucchetto 1 · Bonus o CD"
    ],
  ).toBe("+3");
  expect(traits("Goliath", fields)["Capacità di trasporto (lb)"]).toBe("240");
  expect(
    traits("Dragonide", { ...fields, "Opzione · Ascendenza": "Rosso" })
      .Resistenze,
  ).toBe("Fuoco");
});
