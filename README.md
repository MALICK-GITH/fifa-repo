# Foot Tv

TanStack Start + TypeScript + React + Tailwind CSS. Live FIFA 3x3 matches, odds,
standings, predictions and automatic bookmaker coupons.

The project installs with **Bun** against `bun.lock`. `npm install` fails on the
peer graph, so use Bun (or `npm install --legacy-peer-deps` if you must).

## Requirements

- Bun 1.4.x (Node.js >= 22.12 to run the built server)
- A Supabase project (URL + keys)
- `LOVABLE_API_KEY` only for the match assistant route

## Local development

```sh
bun install
cp .env.example .env   # fill in the values
bun run dev            # http://localhost:8080 (PORT overrides)
```

## Environment

`.env.example` lists every variable. Two rules matter when you self-host:

- Browser-visible Supabase values must be present **at build time** as
  `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
- Server code reads `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` /
  `SUPABASE_SERVICE_ROLE_KEY`. Set both pairs; they hold the same values except
  the service role key, which stays server-side.

## Build and run

```sh
bun run build          # emits .output (Nitro preset node-server by default)
bun run start          # node .output/server/index.mjs
```

## Deploy anywhere

The build target is a Nitro preset, selected by `NITRO_PRESET`. Nothing in the
config is tied to one host.

| Host | Command |
| --- | --- |
| Node / VPS / Docker / Railway / Render / Fly | `NITRO_PRESET=node-server bun run build` then `bun run start` |
| Vercel | `NITRO_PRESET=vercel bun run build` |
| Netlify | `NITRO_PRESET=netlify bun run build` |
| Bun | `NITRO_PRESET=bun bun run build && bun .output/server/index.mjs` |
| Cloudflare Workers | `NITRO_PRESET=cloudflare-module bun run build` (also add `@cloudflare/vite-plugin` + `wrangler.jsonc`) |
| Deno Deploy | `NITRO_PRESET=deno-deploy bun run build` |

Any other Nitro preset name works the same way.

### Render / managed hosts

- Build command: `bun install --frozen-lockfile && bun run build`
- Start command: `bun run start`
- Output directory: `.output`

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the dashboard
before the first build. They are baked into the client bundle.

### Docker

```sh
docker build -t foot-tv \
  --build-arg VITE_SUPABASE_URL="$VITE_SUPABASE_URL" \
  --build-arg VITE_SUPABASE_PUBLISHABLE_KEY="$VITE_SUPABASE_PUBLISHABLE_KEY" .
docker run -p 3000:3000 --env-file .env foot-tv
```

The server listens on `PORT` (default 3000 in the image).

## Tests and checks

```sh
bun run test
bun run lint
```

## About Lovable

The project was generated on Lovable, but nothing in the build depends on
Lovable's Vite wrapper anymore: it uses the public TanStack Start Vite plugin
plus Nitro, so every preset above is available. The Lovable-managed block was
removed from `AGENTS.md`; Lovable may re-add it if you keep editing there.
