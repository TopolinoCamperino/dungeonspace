import { test, expect } from "vitest";
import { importJob, cacheKey } from "../../packages/domain/uvtt";
test("importazione progressiva e calibrazione", async () => {
  const raw = JSON.stringify({
    resolution: { map_origin: { x: 1, y: 0 }, pixels_per_grid: 50 },
    line_of_sight: [Array.from({ length: 25 }, (_, i) => ({ x: i + 1, y: 0 }))],
    objects_line_of_sight: [
      [
        { x: 1, y: 1 },
        { x: 2, y: 1 },
      ],
    ],
    portals: [
      {
        bounds: [
          { x: 1, y: 0 },
          { x: 2, y: 0 },
        ],
        closed: false,
      },
    ],
    lights: [{ position: { x: 1, y: 1 }, range: 2 }],
  });
  const job = importJob(raw);
  expect(job.advance().done).toBe(false);
  const { done, plan } = job.advance();
  expect(done).toBe(true);
  expect(plan.edges).toHaveLength(27);
  expect(plan.edges[0].b.x).toBe(50);
  expect(plan.edges[24]).toMatchObject({ physical: false, visual: true });
  expect(plan.edges[25].physical).toBe(false);
  expect(plan.edges[26].kind).toBe("light");
  const data = new TextEncoder().encode(raw).buffer;
  expect(await cacheKey(data, 50)).not.toBe(await cacheKey(data, 51));
  expect(() => importJob(raw, -1)).toThrow();
});
