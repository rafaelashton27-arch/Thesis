import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

// False until you put your real anon key in the .env file.
export const isConfigured = Boolean(url && key && !key.includes('PASTE'))

export const supabase = createClient(url || 'http://localhost', key || 'missing-key')

// A separate, memory-only client: lets the admin create an account without being logged out.
export const createSignupClient = () =>
  createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'vetcare-add-user' },
  })
