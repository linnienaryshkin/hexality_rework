import { defineConfig } from "vite";
import { svelte } from "vite-plugin-svelte";

export default defineConfig({
  base: "/",
  plugins: [svelte()],
  build: {
    rollupOptions: {
      output: {
        format: "es",
      },
    },
  },
  resolve: {
    alias: {
      "@engine": "/src/engine/index",
      "@api": "/src/api/index",
    },
  },
});
