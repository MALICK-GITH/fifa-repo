// Auth is optional here: matches, odds, standings and coupons never read a
// Supabase session. Missing keys must not take the whole app down, and a dead
// auth endpoint must not fail the server call either.
import { createMiddleware } from '@tanstack/react-start'
import { hasSupabaseEnv, supabase } from './client'

export const attachSupabaseAuth = createMiddleware({ type: 'function' }).client(
  async ({ next }) => {
    if (!hasSupabaseEnv()) {
      return next({ headers: {} })
    }
    try {
      const { data } = await supabase.auth.getSession()
      const token = data.session?.access_token
      return next({
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
    } catch {
      return next({ headers: {} })
    }
  },
)
