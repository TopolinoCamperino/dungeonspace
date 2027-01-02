import { expect, type Page } from "@playwright/test";
import { png, type TableDatabase } from "./table-database";

type Picture = {
  width: number;
  height: number;
  data: Uint8ClampedArray;
  step: number;
};

/** A map uploaded by a master, already in the bucket. */
export async function upload(
  { cid, rpc, bucket }: TableDatabase,
  uid: string,
  heading: string,
  { width, height, data, step }: Picture,
) {
  const mid = (await rpc(uid, "add_campaign_map", {
    cid,
    heading,
    license_note: "Immagine di prova",
    image: { x: 0, y: 0, w: width, h: height, width, height },
    step,
    variant: false,
  })) as string;
  for (const part of ["dm", "thumb"])
    bucket.set(
      ["campaign", cid, mid, part].join("/"),
      png(width, height, 2, (i) => data[Math.floor(i / 3) * 4 + (i % 3)]),
    );
  await rpc(uid, "finish_campaign_map", { cid, mid });
  return mid;
}

/** Opens the editor from the maps of the account. */
export async function edit(
  page: Page,
  title: string,
  squares?: [number, number],
) {
  await page.goto("/access");
  await page.getByRole("tab", { name: "Mappe" }).click();
  await page.getByRole("button", { name: "Le tue" }).click();
  await page.getByRole("button", { name: "Muri e luci di " + title }).click();
  return editor(page, title, squares);
}

/** The hands of a master on the map. Points are given in squares. */
export async function editor(
  page: Page,
  title: string,
  [across, down] = [16, 10],
  /** In place of the map of the table. */
  live = false,
) {
  const box = live
    ? page.getByRole("region", { name: "Muri e luci di " + title })
    : page.getByRole("dialog", { name: "Editor di " + title });
  const map = box.getByLabel("Mappa di " + title);
  await expect(map).toBeVisible({ timeout: 20000 });
  await expect(box.locator("[data-magnet]")).toBeAttached();
  const at = async (x: number, y: number) => {
    const { x: left, y: top, width, height } = (await map.boundingBox())!;
    const side = Math.min(width / across, height / down) * 0.97;
    return [
      left + width / 2 + (x - across / 2) * side,
      top + height / 2 + (y - down / 2) * side,
    ] as const;
  };
  return {
    box,
    map,
    walls: () =>
      box
        .locator("[data-walls]")
        .getAttribute("data-walls")
        .then((n) => Number(n)),
    offered: () =>
      box
        .locator("[data-walls]")
        .getAttribute("data-offer")
        .then((n) => (n === null ? undefined : Number(n))),
    button: (name: string) => box.getByRole("button", { name, exact: true }),
    async click(x: number, y: number, button: "left" | "right" = "left") {
      await page.mouse.click(...(await at(x, y)), { button });
    },
    async drag(...points: [number, number][]) {
      await page.mouse.move(...(await at(...points[0])));
      await page.mouse.down();
      for (const point of points.slice(1))
        await page.mouse.move(...(await at(...point)), { steps: 5 });
      await page.mouse.up();
    },
    /** Dark where nothing of the map shows through. */
    async pixel(x: number, y: number) {
      const [px, py] = await at(x, y);
      return map.evaluate(
        async (canvas: HTMLCanvasElement, [px, py]) => {
          await new Promise((done) =>
            requestAnimationFrame(() => requestAnimationFrame(done)),
          );
          const { left, top } = canvas.getBoundingClientRect();
          const k = canvas.width / canvas.clientWidth;
          return [
            ...canvas
              .getContext("2d")!
              .getImageData((px - left) * k, (py - top) * k, 1, 1).data,
          ];
        },
        [px, py],
      );
    },
  };
}
