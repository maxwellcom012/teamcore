import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

// The desktop shell loads the built bundle from the local filesystem,
// so asset URLs must stay relative.
export default defineConfig({
  base: "./",
  plugins: [react()],
  resolve: {
    alias: {
      "@desktop": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 5180,
    strictPort: true,
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2022",
  },
});
