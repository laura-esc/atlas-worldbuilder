import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Two pages, like before: the home page and the studio. Relative paths in the
// build, so the site works from any folder, not only a domain root.
export default defineConfig({
  plugins: [react()],
  base: "./",
  build: {
    rollupOptions: {
      input: { home: "index.html", studio: "studio.html" },
    },
  },
});
