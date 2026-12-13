import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig, loadEnv } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";

// Deploy target is chosen at build time, not baked in:
//   NITRO_PRESET=node-server        Node / Docker / Railway / Render / Fly (default)
//   NITRO_PRESET=vercel             Vercel
//   NITRO_PRESET=netlify            Netlify
//   NITRO_PRESET=bun                Bun
//   NITRO_PRESET=cloudflare-module  Cloudflare Workers (needs @cloudflare/vite-plugin)
// Any other Nitro preset name works the same way.
export default defineConfig(({ mode }) => {
  // Prefix "" so shell variables (PORT, NITRO_PRESET, CI secrets) are visible here too.
  const env = loadEnv(mode, ".", "");
  const preset = env["NITRO_PRESET"]?.trim() || "node-server";
  const port = Number(env["PORT"] ?? 8080);

  return {
    server: {
      // Bind every interface so containers, LAN devices and sandbox proxies reach the dev server.
      host: "0.0.0.0",
      port,
      strictPort: false,
    },
    plugins: [
      tanstackStart({
        // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
        server: { entry: "server" },
      }),
      nitro({ preset }),
      viteReact(),
      tailwindcss(),
      tsConfigPaths(),
    ],
    resolve: {
      dedupe: ["react", "react-dom", "@tanstack/react-router", "@tanstack/react-query"],
    },
  };
});
