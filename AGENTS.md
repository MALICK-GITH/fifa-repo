# Foot Tv — project rules

- The build target is a Nitro preset (`NITRO_PRESET`, default `node-server`). Keep
  `vite.config.ts` free of host-specific plugins so every deployment target keeps
  building: Node/Docker, Vercel, Netlify, Bun, Cloudflare, Deno.
- Configuration comes from the environment (see `.env.example`). Never commit
  secret values.

- Keep the tournament's existing query and URL-driven views when changing presentation, so scores and navigation remain consistent.
- Use explicit React hook imports in the mobile detector to avoid reliance on a global React namespace.
- Match odds come from their own server function and query (src/lib/odds*.ts), separate from the standings query, so a failing odds feed never hides the standings.
- Resolve the provider's current iteration before fetching standings, never substitute an archive, and preserve provider positions to avoid displaying another season or inventing tie-breaks.
- Keep standings refresh settings in football.query.ts and disable HTTP caching for standings reads so polling and return-to-app refreshes use the provider's latest snapshot.
- Share odds query settings in odds.query.ts between list and detail pages to keep live snapshots consistent.
- Keep deterministic Poisson–Elo calculations in prediction.ts, using only current-competition standings; derive a smoothed Elo equivalent from wins/draws, blend its expected score equally with the goal-rate share while preserving total goals, and never imply historical Elo or calibrated certainty.
- Parse every bet option in odds.ts (one stable id per option) and keep coupon selection rules in coupon.ts, so the prediction page and automatic coupons read the same options.

- Keep prediction presentation limited to suggested markets and automatic coupon generation; calculations remain in prediction.ts so presentation changes do not alter selection logic.
- Return at most one suggestion per match across all eligible market families, ranked by calculated probability with stable option-id tie-breaking; share it with automatic coupons to keep both views consistent.

- Create bookmaker coupon codes only through coupon-code.functions.ts (payload and read-back check in coupon-code.ts); show a code only after the bookmaker returns the same selections, so no invented or partial code is ever displayed.

- Issue codes only for Coldbet; its host, partner, timeout and headers live in the COLDBET constant of coupon-code.ts and are sent in both SaveCoupon and GetCoupon, because codes are partner-scoped. Network logic stays in coupon-code.server.ts with an injectable fetch so tests never hit the bookmaker; FIFA matches use Kind 1.
