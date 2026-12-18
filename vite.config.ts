import { defineConfig } from "vite";
import { randomUUID } from "node:crypto";
import type { ServerResponse } from "node:http";
import { command, initial } from "./packages/domain/game.ts";

export default defineConfig({
  server: { cors: false },
  plugins: [
    {
      name: "local-table",
      configureServer(server) {
        const key = process.env.DS_TEST === "1" ? "test-dm" : randomUUID();
        let game = initial();
        const streams = new Set<ServerResponse>();
        const send = (stream: ServerResponse) =>
          stream.write(
            "data: " +
              JSON.stringify({ ...game, online: streams.size }) +
              "\n\n",
          );
        const publish = () => streams.forEach(send);
        server.httpServer?.once("listening", () => {
          const addr = server.httpServer?.address();
          if (addr && typeof addr !== "string")
            console.log("Master  http://127.0.0.1:" + addr.port + "/#" + key);
        });
        server.middlewares.use("/table", async (req, res) => {
          res.setHeader("Cache-Control", "no-store");
          const host = req.headers.host;
          if (
            !host ||
            !/^127\.0\.0\.1:\d+$/.test(host) ||
            (req.headers.origin && req.headers.origin !== "http://" + host)
          ) {
            res.writeHead(403).end();
            return;
          }
          const role =
            req.headers.authorization === "Bearer " + key ? "dm" : "player";
          if (req.method === "GET" && req.url === "/events") {
            res.writeHead(200, {
              "Content-Type": "text/event-stream",
              Connection: "keep-alive",
            });
            streams.add(res);
            res.on("close", () => {
              streams.delete(res);
              publish();
            });
            publish();
            return;
          }
          res.setHeader("Content-Type", "application/json");
          if (req.method === "GET" && req.url === "/revision") {
            res.end(JSON.stringify(game.revision));
            return;
          }
          if (req.method === "GET" && req.url === "/role") {
            res.end(JSON.stringify(role));
            return;
          }
          if (
            req.method !== "POST" ||
            req.url !== "/command" ||
            req.headers["content-type"] !== "application/json"
          ) {
            res.writeHead(400).end();
            return;
          }
          try {
            let body = "";
            for await (const part of req) {
              body += part;
              if (body.length > 2048) {
                res.writeHead(413).end();
                return;
              }
            }
            const { action, revision } = JSON.parse(body);
            if (!action || typeof action.type !== "string")
              throw Error("Comando mancante");
            game = command(game, role, revision, action);
            publish();
            res.end(JSON.stringify(game));
          } catch (err) {
            res.writeHead(409).end(
              JSON.stringify({
                error:
                  err instanceof Error && !(err instanceof SyntaxError)
                    ? err.message
                    : "Richiesta non valida",
              }),
            );
          }
        });
      },
    },
  ],
});
