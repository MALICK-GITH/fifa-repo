# Portable image for any container host (Docker, Railway, Render, Fly, Koyeb, a VPS).
# The Nitro preset defaults to node-server; override with --build-arg NITRO_PRESET=...
FROM oven/bun:1.4.5 AS build
WORKDIR /app

ARG NITRO_PRESET=node-server
ENV NITRO_PRESET=${NITRO_PRESET}

# Browser-visible Supabase config is baked in at build time.
ARG VITE_SUPABASE_URL=
ARG VITE_SUPABASE_PUBLISHABLE_KEY=
ENV VITE_SUPABASE_URL=${VITE_SUPABASE_URL}
ENV VITE_SUPABASE_PUBLISHABLE_KEY=${VITE_SUPABASE_PUBLISHABLE_KEY}

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY . .
RUN bun run build

FROM oven/bun:1.4.5 AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

COPY --from=build /app/.output ./.output
COPY --from=build /app/node_modules ./node_modules

EXPOSE 3000
CMD ["bun", ".output/server/index.mjs"]
