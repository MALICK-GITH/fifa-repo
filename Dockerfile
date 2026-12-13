# Portable image for any container host (Docker, Railway, Render, Fly, Koyeb, a VPS).
# The Nitro preset defaults to node-server; override with --build-arg NITRO_PRESET=...
FROM node:22-alpine AS build
WORKDIR /app

ARG NITRO_PRESET=node-server
ENV NITRO_PRESET=${NITRO_PRESET}

# Browser-visible Supabase config is baked in at build time.
ARG VITE_SUPABASE_URL=
ARG VITE_SUPABASE_PUBLISHABLE_KEY=
ENV VITE_SUPABASE_URL=${VITE_SUPABASE_URL}
ENV VITE_SUPABASE_PUBLISHABLE_KEY=${VITE_SUPABASE_PUBLISHABLE_KEY}

COPY package.json bun.lock ./
RUN npm install --no-audit --no-fund

COPY . .
RUN npm run build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund && npm cache clean --force

COPY --from=build /app/.output ./.output

EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
