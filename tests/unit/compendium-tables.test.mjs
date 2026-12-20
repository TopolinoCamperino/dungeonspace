import { expect, test } from "vitest";
import { prose } from "../../scripts/compendium-tables.mjs";

test("ricompone un titolo di sottoclasse diviso su due righe del PDF", () => {
  const lines = [
    {
      text: "Custode Subclass: Ordine della",
      size: 14,
      font: "title",
      x: 313,
      y: 731,
    },
    { text: "Quercia", size: 14, font: "title", x: 313, y: 717 },
    {
      text: "I guardiani difendono il bosco.",
      size: 10,
      font: "body",
      x: 313,
      y: 701,
    },
    { text: "Level 3: Riparo", size: 12, font: "title", x: 313, y: 679 },
    {
      text: "Ottieni una nuova competenza.",
      size: 10,
      font: "body",
      x: 313,
      y: 665,
    },
  ];
  expect(prose(lines, "class")).toEqual([
    {
      heading: "Custode Subclass: Ordine della Quercia",
      paragraphs: ["I guardiani difendono il bosco."],
    },
    {
      heading: "Level 3: Riparo",
      paragraphs: ["Ottieni una nuova competenza."],
    },
  ]);
});
