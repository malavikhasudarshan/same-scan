import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { viteCommonjs } from "@originjs/vite-plugin-commonjs";
import { nodePolyfills } from "vite-plugin-node-polyfills";

/**
 * All SIIM hackathon traffic goes through this dev proxy so the `apikey`
 * header is attached server-side (key never reaches client code) and CORS
 * never comes into play. Put SIIM_API_KEY=siimrsna_... in .env (gitignored).
 */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apikey = env.SIIM_API_KEY ?? "";
  return {
    // "/" for Netlify/local; set DEPLOY_BASE=/same-scan/ for GitHub Pages builds
    base: env.DEPLOY_BASE ?? "/",
    plugins: [react(), viteCommonjs(), nodePolyfills({ include: ["events", "stream", "util"] })],
    optimizeDeps: {
      exclude: ["@cornerstonejs/dicom-image-loader"],
      include: ["dicom-parser"],
    },
    worker: { format: "es" as const },
    server: {
      proxy: {
        "/siim": {
          target: "https://hackathon.siim.org",
          changeOrigin: true,
          rewrite: (p: string) => p.replace(/^\/siim/, ""),
          headers: apikey ? { apikey } : {},
        },
      },
    },
  };
});
