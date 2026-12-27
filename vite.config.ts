import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  base: "/",
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        format: "es",
      },
    },
  },
  resolve: {
    alias: {
      "@engine": path.resolve(__dirname, "./src/engine"),
      "@api": path.resolve(__dirname, "./src/api"),
    },
  },
});
