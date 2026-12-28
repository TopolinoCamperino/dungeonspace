import { findWalls, type Picture } from "../../packages/domain/walls";
import type { Spot } from "../../packages/domain/raster";

/** Away from the page, which would stay still for many seconds. */
onmessage = ({
  data: { picture, step, clicks },
}: MessageEvent<{ picture: Picture; step: number; clicks: Spot[] }>) =>
  postMessage(findWalls(picture, step, { clicks }));
