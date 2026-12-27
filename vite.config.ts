import { defineConfig } from "vite";

export default defineConfig({
  base: "/",
  resolve: {
    alias: {
      "@engine": "/src/engine/index",
      "@server": "/src/server/index",
    },
  },
});
