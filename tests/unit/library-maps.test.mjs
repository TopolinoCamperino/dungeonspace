import { expect, test } from "vitest";
import { mapIndex } from "../../scripts/library-maps.mjs";

const image = (path, more) => ({
  type: "image",
  imageType: "map",
  href: { type: "internal", path },
  ...more,
});
const assets = Object.fromEntries(
  [
    "adventure/VEoR/028-map-2.01-sanctum.webp",
    "adventure/VEoR/029-map-2.01-sanctum-player.webp",
    "adventure/VEoR/thumbnail/028-map-2.01-sanctum.webp",
    "book/XDMG/222-map-12.07-keep.webp",
    "book/XDMG/223-map-12.07-keep-player.webp",
    "adventure/FRAiF/176-map-07.001-lost-library.webp",
    "adventure/FRAiF/177-map-07.001-lost-library-player.webp",
    "book/XMM/1.webp",
  ].map((path) => [path, ["hash", 0, 1, "sum"]]),
);
const texts = {
  "data/adventure/adventure-veor.json": JSON.stringify({
    adventureData: [
      {
        data: [
          {
            name: "Chapter 2",
            entries: [
              image("adventure/VEoR/028-map-2.01-sanctum.webp", {
                id: "a",
                title: "Map 2.1: The {@area Sanctum|1|x}",
                grid: { type: "square", size: 120, scale: 2, offsetX: 30 },
              }),
              image("adventure/VEoR/029-map-2.01-sanctum-player.webp", {
                imageType: "mapPlayer",
                mapParent: { id: "a" },
              }),
              { type: "image", href: { path: "book/XMM/1.webp" } },
              image("adventure/VEoR/missing.webp"),
            ],
          },
        ],
      },
    ],
  }),
  // Here the version for players is only told by its name.
  "data/book/book-xdmg.json": JSON.stringify({
    bookData: [
      {
        data: [
          {
            name: "Appendix",
            entries: [
              image("book/XDMG/222-map-12.07-keep.webp", { title: "Keep" }),
              image("book/XDMG/223-map-12.07-keep-player.webp"),
            ],
          },
        ],
      },
    ],
  }),
  "data/book/book-phb.json": "non letto",
};

test("abbina le mappe alla versione giocatori e legge la griglia", () => {
  expect(mapIndex(texts, assets)).toEqual([
    {
      source: "VEoR",
      title: "The Sanctum",
      chapter: "Chapter 2",
      dm: "adventure/VEoR/028-map-2.01-sanctum.webp",
      player: "adventure/VEoR/029-map-2.01-sanctum-player.webp",
      thumb: "adventure/VEoR/thumbnail/028-map-2.01-sanctum.webp",
      grid: [60, 15, 0],
    },
    {
      source: "XDMG",
      title: "Keep",
      chapter: "Appendix",
      dm: "book/XDMG/222-map-12.07-keep.webp",
      player: "book/XDMG/223-map-12.07-keep-player.webp",
      grid: undefined,
    },
    {
      source: "FRAiF",
      title: "Lost Library",
      chapter: "Altre mappe",
      dm: "adventure/FRAiF/176-map-07.001-lost-library.webp",
      player: "adventure/FRAiF/177-map-07.001-lost-library-player.webp",
    },
  ]);
});
