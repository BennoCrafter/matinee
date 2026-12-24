import solid from "@solidjs/vite-plugin";
import { defineConfig } from "vitest/config";
import { fakeServer } from "./e2e/fake-server.ts";

const server = "http://localhost:8017";

export default defineConfig({
  // FAKE=1 answers /api and /img from memory with invented titles, no Python needed
  plugins: [solid(), process.env.FAKE ? fakeServer() : null],
  server: process.env.FAKE ? {} : { proxy: { "/api": server, "/img": server } },
  // the browsers that know light-dark() and oklch(from …): rewritten for older ones, the previews of both modes break
  build: { target: "es2023", cssTarget: ["chrome125", "safari18", "firefox128"] },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
