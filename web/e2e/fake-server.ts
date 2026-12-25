import { readFileSync } from "node:fs";
import type { Plugin } from "vite";
import { createFake, fakeImage } from "./fake-api.ts";

/** Answers /api and /img inside the dev server. Everything resets when it restarts. */
export function fakeServer(): Plugin {
  const fake = createFake();
  return {
    name: "matinee-fake",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? "/";
        if (url.startsWith("/img/")) return void res.setHeader("Content-Type", "image/svg+xml").end(fakeImage(url));
        if (url === "/api/recap/music/0") return void res.setHeader("Content-Type", "audio/mp4").end(readFileSync(new URL("../../matinee/music/projector-screen.m4a", import.meta.url)));
        if (!url.startsWith("/api/")) return next();
        const chunks: Buffer[] = [];
        req.on("data", (c) => chunks.push(c));
        req.on("end", () => {
          const json = req.headers["content-type"]?.includes("json");
          const answer = fake(req.method ?? "GET", url, json ? JSON.parse(Buffer.concat(chunks).toString()) : {});
          res.statusCode = answer.status;
          if (answer.lines) return void answer.lines.forEach((line, i, all) => setTimeout(() => res[i === all.length - 1 ? "end" : "write"](`${JSON.stringify(line)}\n`), 1500 * (i + 1)));
          res.setHeader("Content-Type", "application/json").end(JSON.stringify(answer.body));
        });
      });
    },
  };
}
