import { defineConfig, type Plugin } from "vitest/config";
import react from "@vitejs/plugin-react";

/** With TUURAUS_API=memory, the dev and preview servers also serve /api on an in-memory Postgres. */
function memoryApi(): Plugin {
  const mount = async (attach: (fn: never) => void) => {
    const { createDevApi } = await import("./server/devApi.js");
    attach((await createDevApi()) as never);
  };
  return {
    name: "tuuraus-memory-api",
    configureServer: (server) => mount(server.middlewares.use.bind(server.middlewares)),
    configurePreviewServer: (server) => mount(server.middlewares.use.bind(server.middlewares)),
  };
}

export default defineConfig({
  plugins: [react(), ...(process.env.TUURAUS_API === "memory" ? [memoryApi()] : [])],
  test: { include: ["src/**/*.test.ts", "server/**/*.test.ts"] },
});
