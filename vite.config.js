import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  // Recharts makes the one bundle a little over the default 500 kB warning.
  build: { chunkSizeWarningLimit: 800 },
});
