const limits = {
  dm: 8 * 1024 ** 2,
  player: 8 * 1024 ** 2,
  thumb: 256 * 1024,
  tiles: 16 * 1024 ** 2,
};
const uuid = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const mapPath = new RegExp(
  "^/campaign-maps/(" + uuid + ")/(" + uuid + ")/(dm|player|thumb|tiles)$",
);
const stored = (cid, mid, part) => ["campaign", cid, mid, part].join("/");
/** The tiles are of the map, whatever campaign is playing it. */
const cutOf = (mid) => ["campaign", mid, "tiles"].join("/");

/** The type written in the first bytes. Nothing else is stored as an image. */
function imageType(bytes) {
  const text = (from, to) => String.fromCharCode(...bytes.subarray(from, to));
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return "image/webp";
  if (text(0, 3) === "\xff\xd8\xff") return "image/jpeg";
  if (text(0, 8) === "\x89PNG\r\n\x1a\n") return "image/png";
  return null;
}

/**
 * Keeps only the tiles that a player has discovered and does not have yet.
 * The layout is written in packages/domain/tiles.ts. Null when the picture
 * was cut for another grid.
 */
export function discovered(file, key, seen, have) {
  const view = new DataView(file.buffer, file.byteOffset, file.length);
  if (file.length < 20) return null;
  const cut = [...file.subarray(0, 16)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  if (cut !== key.replaceAll("-", "")) return null;
  const count = view.getUint32(16),
    start = 20 + count * 4;
  if (start > file.length) return null;
  const bit = (mask, i) =>
    ((parseInt(mask.slice((i >> 3) * 2, (i >> 3) * 2 + 2), 16) || 0) >>
      (i & 7)) &
    1;
  const given = [];
  let from = start,
    size = start;
  for (let i = 0; i < count; i++) {
    const to = view.getUint32(20 + i * 4);
    if (to < from || to > file.length) return null;
    given.push(file.subarray(from, bit(seen, i) && !bit(have, i) ? to : from));
    size += given[i].length;
    from = to;
  }
  const answer = new Uint8Array(size);
  const written = new DataView(answer.buffer);
  answer.set(file.subarray(0, 20));
  let end = start;
  given.forEach((tile, i) => {
    answer.set(tile, end);
    end += tile.length;
    written.setUint32(20 + i * 4, end);
  });
  return answer;
}

/**
 * The maps of the masters, in the same private bucket. The database decides
 * who can read or write each one, with the session of who is asking.
 */
async function campaignMaps(request, env, { url, key }, send) {
  const answer = (status, body = null, headers = {}) =>
    new Response(body, {
      status,
      headers: {
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        ...headers,
      },
    });
  const { pathname, searchParams } = new URL(request.url);
  const clean = pathname === "/campaign-maps/clean";
  const found = pathname.match(mapPath);
  if (!clean && !found) return answer(404);
  if (!(clean ? ["POST"] : ["GET", "PUT"]).includes(request.method))
    return answer(405);
  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return answer(401);
  async function ask(name, body) {
    const res = await send(url + "/rest/v1/rpc/" + name, {
      method: "POST",
      headers: {
        apikey: key,
        authorization,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw res.status === 401 ? 401 : 503;
    return res.status === 204 ? null : res.json();
  }
  try {
    if (clean) {
      const rows = await ask("discarded_maps", {});
      if (rows.length) {
        await env.BOOKS.delete(
          rows.flatMap((row) => [
            cutOf(row.map_id),
            ...Object.keys(limits).map((part) =>
              stored(row.campaign_id, row.map_id, part),
            ),
          ]),
        );
        await ask("forget_maps", { ids: rows.map((row) => row.map_id) });
      }
      return answer(204);
    }
    const [, cid, mid, part] = found;
    const writing = request.method === "PUT";
    if (writing && Number(request.headers.get("Content-Length")) > limits[part])
      return answer(413);
    if (part === "tiles" && !writing) {
      const known = await ask("seen_tiles", { cid, mid });
      const have = searchParams.get("have") ?? "";
      if (!/^[0-9a-f]{0,900}$/.test(have)) return answer(400);
      let tiles = null;
      // Those cut before the maps belonged to an account are under the campaign.
      for (const name of known ? [cutOf(mid), stored(cid, mid, part)] : []) {
        const file = await env.BOOKS.get(name);
        tiles =
          file &&
          discovered(
            new Uint8Array(await file.arrayBuffer()),
            known.key,
            known.tiles,
            have,
          );
        if (tiles) break;
      }
      return tiles
        ? answer(200, tiles, { "Content-Type": "application/octet-stream" })
        : answer(404);
    }
    if (
      (await ask("campaign_map_access", { cid, mid, part, writing })) !== true
    )
      return answer(writing ? 403 : 404);
    if (!writing) {
      const data = await env.BOOKS.get(stored(cid, mid, part));
      return data
        ? answer(200, data.body, {
            "Content-Type":
              data.httpMetadata?.contentType ?? "application/octet-stream",
          })
        : answer(404);
    }
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.length > limits[part]) return answer(413);
    const contentType =
      part === "tiles" ? "application/octet-stream" : imageType(bytes);
    if (!bytes.length || !contentType) return answer(415);
    const name = part === "tiles" ? cutOf(mid) : stored(cid, mid, part);
    await env.BOOKS.put(name, bytes, {
      httpMetadata: { contentType },
    });
    return answer(204);
  } catch (error) {
    return answer(error === 401 ? 401 : 503);
  }
}

export function books({ url, key, ids, assets = {} }, requestUser = fetch) {
  return {
    async fetch(request, env) {
      const path = new URL(request.url).pathname;
      if (path.startsWith("/campaign-maps/"))
        return campaignMaps(request, env, { url, key }, requestUser);
      if (!path.startsWith("/catalog-data/")) return env.ASSETS.fetch(request);
      const hash = path.slice("/catalog-data/".length);
      const fail = (status) =>
        new Response(null, {
          status,
          headers: { "Cache-Control": "no-store" },
        });
      let file;
      try {
        file = hash.startsWith("media/")
          ? decodeURIComponent(hash.slice(6))
          : "";
      } catch {
        return fail(404);
      }
      const asset = Object.hasOwn(assets, file) ? assets[file] : null;
      if (!asset && !ids.includes(hash)) return fail(404);
      const object = asset ? "media/" + asset[0] : "catalog/" + hash + ".json";
      try {
        if (request.method === "HEAD") {
          const meta = await env.BOOKS.head(object);
          return meta
            ? new Response(null, {
                headers: {
                  "Content-Length": String(asset ? asset[2] : meta.size),
                  "Cache-Control": "no-store",
                },
              })
            : fail(404);
        }
        if (request.method !== "GET") return fail(405);
        const authorization = request.headers.get("Authorization");
        if (!authorization?.startsWith("Bearer ")) return fail(401);
        const user = await requestUser(url + "/auth/v1/user", {
          headers: { apikey: key, authorization },
          redirect: "manual",
          signal: AbortSignal.timeout(8000),
        });
        if (!user.ok) return fail(user.status >= 500 ? 503 : 401);
        if (!(await user.json()).id) return fail(401);
        const data = asset
          ? await env.BOOKS.get(object, {
              range: { offset: asset[1], length: asset[2] },
            })
          : await env.BOOKS.get(object);
        return data
          ? new Response(data.body, {
              headers: {
                "Content-Type": asset
                  ? file.endsWith(".pdf")
                    ? "application/pdf"
                    : "image/webp"
                  : "application/json",
                ...(asset ? { "X-Content-SHA256": asset[3] } : {}),
                "Cache-Control": "private, no-store",
                "X-Content-Type-Options": "nosniff",
              },
            })
          : fail(404);
      } catch {
        return fail(503);
      }
    },
  };
}
