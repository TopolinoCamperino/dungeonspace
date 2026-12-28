import { PGlite, type Transaction } from "@electric-sql/pglite";
// @ts-expect-error The worker is plain JavaScript.
import { books } from "../../scripts/books-worker.mjs";
import type { BrowserContext, Route, WebSocketRoute } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
import { deflateSync, crc32 } from "node:zlib";

const user = (n: number) => `33000000-0000-0000-0000-00000000000${n}`;
export const people = { dm: user(1), mara: user(2), ivo: user(3) };

/** A picture with one byte for each pixel, or three. */
export function png(
  width: number,
  height: number,
  color: 0 | 2,
  value: (at: number) => number,
) {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const size = Buffer.alloc(4),
      sum = Buffer.alloc(4);
    size.writeUInt32BE(data.length);
    sum.writeUInt32BE(crc32(body));
    return Buffer.concat([size, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, color, 0, 0, 0], 8);
  const line = width * (color ? 3 : 1);
  const rows = Buffer.alloc((line + 1) * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < line; x++)
      rows[y * (line + 1) + x + 1] = value(y * line + x);
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
/** A plain floor of tiles, in a color that tells one image from the other. */
export const floor = (width: number, height: number, tone: number) =>
  png(
    width,
    height,
    0,
    (i) =>
      tone +
      ((Math.floor((i % width) / 40) + Math.floor(i / width / 40)) % 2
        ? 10
        : 0),
  ).toString("base64");

type Shape = {
  names: string[] | null;
  types: string[];
  set: boolean;
  composite: boolean;
  none: boolean;
};

/**
 * The real migrations in memory, answering the pages as the public address of
 * the database does. Every request runs under the role of who sent it.
 */
export async function openDatabase() {
  const db = new PGlite();
  await db.exec(readFileSync("scripts/supabase-fixture.sql", "utf8"));
  for (const file of readdirSync("supabase/migrations").sort())
    await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
  for (const [name, id] of Object.entries(people)) {
    await db.query("insert into auth.users values($1,$2,now())", [
      id,
      name + "@example.test",
    ]);
    await db.query("insert into public.profiles(id) values($1)", [id]);
  }
  const { rows } = await db.query<{ cid: string }>(
    "select ds_private.bootstrap($1,'La cripta di prova') as cid",
    [people.dm],
  );
  const cid = rows[0].cid;
  for (const id of [people.mara, people.ivo])
    await db.query("insert into public.memberships values($1,$2,'player')", [
      cid,
      id,
    ]);

  // The signals of the database reach the pages as on the real channel.
  await db.exec(`create or replace function realtime.send(body jsonb,event text,topic text,private boolean) returns void
   language sql security definer as $$select pg_notify('signals',jsonb_build_object('topic',topic,'event',event,'payload',body)::text)$$;`);
  const sockets = new Map<WebSocketRoute, Set<string>>();
  await db.listen("signals", (text) => {
    const { topic, event, payload } = JSON.parse(text);
    for (const [socket, topics] of sockets)
      if (topics.has("realtime:" + topic))
        socket.send(
          JSON.stringify([
            null,
            null,
            "realtime:" + topic,
            "broadcast",
            { type: "broadcast", event, payload },
          ]),
        );
  });
  function connect(socket: WebSocketRoute) {
    sockets.set(socket, new Set());
    socket.onClose(() => void sockets.delete(socket));
    socket.onMessage((data) => {
      const [join, ref, topic, event] = JSON.parse(String(data));
      if (event === "phx_join") sockets.get(socket)?.add(topic);
      socket.send(
        JSON.stringify([
          join,
          ref,
          topic,
          "phx_reply",
          { status: "ok", response: {} },
        ]),
      );
    });
  }

  // The bucket is a list in memory, behind the real worker.
  const bucket = new Map<string, Uint8Array>();
  const url = "https://ds-test.supabase.co";
  const worker = books(
    { url, key: "test", ids: [] },
    async (
      address: string,
      init: { headers: Record<string, string>; body: string },
    ) => {
      const { authorization } = init.headers;
      const uid = authorization.replace("Bearer ", "");
      const value = await rpc(
        uid,
        address.split("/").pop()!,
        JSON.parse(init.body),
      );
      return Response.json(value);
    },
  );
  async function files(route: Route, uid: string) {
    const request = route.request();
    const answer: Response = await worker.fetch(
      new Request(request.url(), {
        method: request.method(),
        headers: { Authorization: "Bearer " + uid },
        body: request.postDataBuffer() as BodyInit | null,
      }),
      {
        BOOKS: {
          get: async (name: string) => {
            const bytes = bucket.get(name);
            return bytes && { body: bytes, arrayBuffer: async () => bytes };
          },
          put: async (name: string, bytes: Uint8Array) =>
            void bucket.set(name, bytes),
          delete: async (names: string[]) =>
            names.forEach((name) => bucket.delete(name)),
        },
      },
    );
    await route.fulfill({
      status: answer.status,
      contentType:
        answer.headers.get("Content-Type") ?? "application/octet-stream",
      body: Buffer.from(await answer.arrayBuffer()),
    });
  }

  const shapes = new Map<string, Shape>();
  async function shape(name: string) {
    if (!shapes.has(name)) {
      const { rows } = await db.query<Shape>(
        `select p.proargnames[1:p.pronargs] as names,
          array(select format_type(t,null) from unnest(p.proargtypes) t) as types,
          p.proretset as set,(p.prorettype='record'::regtype) as composite,p.prorettype='void'::regtype as none
         from pg_proc p where p.pronamespace='public'::regnamespace and p.proname=$1`,
        [name],
      );
      if (!rows[0]) throw Error("Funzione assente: " + name);
      shapes.set(name, rows[0]);
    }
    return shapes.get(name)!;
  }
  async function as<T>(uid: string, work: (tx: Transaction) => Promise<T>) {
    return db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
        uid,
      ]);
      await tx.exec("set local role authenticated");
      return work(tx);
    });
  }
  /** Calls a function as a person, with named arguments. */
  async function rpc(uid: string, name: string, args: Record<string, unknown>) {
    const { names, types, set, composite, none } = await shape(name);
    const values: unknown[] = [];
    const list = Object.entries(args).map(([key, value]) => {
      const type = types[names?.indexOf(key) ?? -1];
      if (!type) throw Error(`Argomento assente: ${name}(${key})`);
      values.push(
        value === null
          ? null
          : type === "jsonb"
            ? JSON.stringify(value)
            : Array.isArray(value)
              ? "{" + value.join(",") + "}"
              : String(value),
      );
      return `${key} => $${values.length}::text::${type}`;
    });
    const { rows } = await as(uid, (tx) =>
      tx.query<Record<string, unknown>>(
        `select * from public.${name}(${list.join(",")})${composite ? "" : " as value"}`,
        values,
      ),
    );
    if (none) return null;
    if (composite) return rows;
    return set ? rows.map((row) => row.value) : (rows[0]?.value ?? null);
  }

  async function answer(route: Route, uid: string) {
    const request = route.request();
    const url = new URL(request.url());
    const name = url.pathname.split("/").pop()!;
    try {
      if (url.pathname.includes("/rpc/")) {
        const json = await rpc(uid, name, request.postDataJSON() ?? {});
        return await route.fulfill({ json });
      }
      if (["campaigns", "memberships", "profiles"].includes(name)) {
        const { rows } = await as(uid, (tx) =>
          tx.query(`select * from public.${name}`),
        );
        return await route.fulfill({ json: rows });
      }
      return await route.fulfill({ json: [] });
    } catch (error) {
      const { code = "500", message } = error as {
        code?: string;
        message: string;
      };
      return route
        .fulfill({
          status: code.startsWith("PT")
            ? Number(code.slice(2))
            : code === "42501"
              ? 403
              : 400,
          json: { code, message },
        })
        .catch(() => undefined);
    }
  }
  /** The person is already signed in, with the table open. */
  async function sit(context: BrowserContext, uid: string) {
    await context.addInitScript(
      ([uid, cid]) => {
        sessionStorage.setItem("table:" + uid, "board:" + cid);
        localStorage.setItem(
          "sb-ds-test-auth-token",
          JSON.stringify({
            user: { id: uid, email: uid.slice(-1) + "@example.test" },
            access_token: "test",
            refresh_token: "fixture",
            expires_at: Math.floor(Date.now() / 1000) + 7200,
            token_type: "bearer",
          }),
        );
      },
      [uid, cid] as const,
    );
    await context.routeWebSocket(/ds-test\.supabase\.co/, connect);
    await context.route("**/campaign-maps/**", (route) => files(route, uid));
    await context.route("https://ds-test.supabase.co/**", (route) =>
      answer(route, uid),
    );
  }
  return { cid, db, rpc, sit, bucket, close: () => db.close() };
}
export type TableDatabase = Awaited<ReturnType<typeof openDatabase>>;

/** Two characters, a map with a wall and a door, and the views of the players. */
export async function prepare({ cid, rpc, bucket }: TableDatabase) {
  const { dm, mara, ivo } = people;
  const fields = {
    "Unità di misura": "ft",
    Livello: "3",
    Velocità: "30",
    Iniziativa: "2",
    CA: "15",
    "Dado vita": "d8",
    "Dadi vita massimi": "3",
    "Dadi vita spesi": "0",
  };
  const attack = (name: string, hit: string, damage: string) => ({
    "Arma o trucchetto · righe": "1",
    "Arma o trucchetto 1 · Nome": name,
    "Arma o trucchetto 1 · Bonus o CD": hit,
    "Arma o trucchetto 1 · Danno e tipo": damage,
  });
  const scores = (values: number[]) =>
    Object.fromEntries(
      [
        "Forza",
        "Destrezza",
        "Costituzione",
        "Intelligenza",
        "Saggezza",
        "Carisma",
      ].map((name, i) => [name, String(values[i])]),
    );
  const save = (sid: string, player: string, data: Record<string, string>) =>
    rpc(dm, "save_sheet", {
      cid,
      sid,
      expected: 0,
      assignee: player,
      payload: { formula: "manual-v1", fields: { ...fields, ...data } },
      motive: "Prova",
    });
  await save("44000000-0000-0000-0000-000000000001", mara, {
    Nome: "Lira",
    Classe: "Ranger",
    PF: "24",
    "PF massimi": "24",
    Risorse: "Marchio 2/2 · riposo lungo",
    "Slot 1 totali": "3",
    "Slot 1 spesi": "0",
    "Caratteristica magica": "Saggezza",
    ...scores([10, 16, 14, 10, 14, 10]),
    ...attack("Arco lungo", "+5", "1d8+3 perforanti"),
  });
  await save("44000000-0000-0000-0000-000000000002", ivo, {
    Nome: "Borin",
    Classe: "Guerriero",
    PF: "30",
    "PF massimi": "30",
    Oro: "5",
    ...scores([16, 10, 16, 8, 10, 12]),
    ...attack("Ascia", "+5", "1d12+3 taglienti"),
  });
  const mid = (await rpc(dm, "add_campaign_map", {
    cid,
    heading: "Cripta",
    license_note: "Immagine di prova",
    image: { x: 0, y: 0, w: 800, h: 600, width: 800, height: 600 },
    step: 40,
    variant: true,
  })) as string;
  for (const [part, shade] of [
    ["dm", 60],
    ["player", 90],
  ] as const)
    bucket.set(
      ["campaign", cid, mid, part].join("/"),
      Buffer.from(floor(800, 600, shade), "base64"),
    );
  await rpc(dm, "finish_campaign_map", { cid, mid });
  await rpc(dm, "save_plan", {
    cid,
    mid,
    expected: 1,
    plan: {
      step: 40,
      edges: [
        {
          kind: "wall",
          a: { x: 400, y: 0 },
          b: { x: 400, y: 240 },
          width: 0.1,
          height: 3,
        },
        {
          kind: "door",
          a: { x: 400, y: 240 },
          b: { x: 400, y: 320 },
          width: 0.1,
          height: 3,
        },
        {
          kind: "wall",
          a: { x: 400, y: 320 },
          b: { x: 400, y: 600 },
          width: 0.1,
          height: 3,
        },
      ],
    },
  });
  const sid = await rpc(dm, "add_scene", {
    cid,
    mid,
    heading: "La cripta",
    version: 2,
  });
  await rpc(dm, "open_scene", { cid, sid, expected: 0 });
}
