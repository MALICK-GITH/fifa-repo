# Foot Tv

TanStack Start + TypeScript + React + Tailwind CSS. Live FIFA 3x3 matches, odds,
standings, predictions and automatic bookmaker coupons.

## Requirements

- Node.js >= 22.12 (or Bun)
- A Supabase project (URL + keys)
- `LOVABLE_API_KEY` only for the match assistant route

## Local development

```sh
npm install
cp .env.example .env   # fill in the values
npm run dev            # http://localhost:8080 (PORT overrides)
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
npm run build          # emits .output (Nitro preset node-server by default)
npm start              # node .output/server/index.mjs
```

## Deploy anywhere

The build target is a Nitro preset, selected by `NITRO_PRESET`. Nothing in the
config is tied to one host.

| Host | Command |
| --- | --- |
| Node / VPS / Docker / Railway / Render / Fly | `NITRO_PRESET=node-server npm run build` then `npm start` |
| Vercel | `NITRO_PRESET=vercel npm run build` |
| Netlify | `NITRO_PRESET=netlify npm run build` |
| Bun | `NITRO_PRESET=bun npm run build && bun .output/server/index.mjs` |
| Cloudflare Workers | `NITRO_PRESET=cloudflare-module npm run build` (also add `@cloudflare/vite-plugin` + `wrangler.jsonc`) |
| Deno Deploy | `NITRO_PRESET=deno-deploy npm run build` |

Any other Nitro preset name works the same way.

The removed Lovable dev dependency is still listed in `bun.lock`; run `bun install`
(or `npm install`) once to refresh the lockfile.

### Docker

```sh
docker build -t foot-tv \
  --build-arg VITE_SUPABASE_URL="$VITE_SUPABASE_URL" \
  --build-arg VITE_SUPABASE_PUBLISHABLE_KEY="$VITE_SUPABASE_PUBLISHABLE_KEY" .
docker run -p 3000:3000 --env-file .env foot-tv
```

The server listens on `PORT` (default 3000 in the image).

### Recommended build settings on managed hosts

- Build command: `npm run build`
- Output directory: `.output`
- Start command: `node .output/server/index.mjs`
- Install command: `npm install`

## Tests and checks

```sh
npm test
npm run lint
```

## About Lovable

The project was generated on Lovable, but nothing in the build depends on
Lovable's Vite wrapper anymore: it uses the public TanStack Start Vite plugin
plus Nitro, so every preset above is available. The Lovable-managed block was
removed from `AGENTS.md`; Lovable may re-add it if you keep editing there.
