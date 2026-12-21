export function books({ url, key, ids, assets = {} }, requestUser = fetch) {
  return {
    async fetch(request, env) {
      const path = new URL(request.url).pathname;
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
