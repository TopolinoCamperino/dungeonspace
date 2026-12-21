export function books({ url, key, ids }, requestUser = fetch) {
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
      if (!ids.includes(hash)) return fail(404);
      const object = "catalog/" + hash + ".json";
      try {
        if (request.method === "HEAD") {
          const meta = await env.BOOKS.head(object);
          return meta
            ? new Response(null, {
                headers: {
                  "Content-Length": String(meta.size),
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
        const data = await env.BOOKS.get(object);
        return data
          ? new Response(data.body, {
              headers: {
                "Content-Type": "application/json",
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
