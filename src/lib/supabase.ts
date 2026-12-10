import { createClient } from '@supabase/supabase-js'

const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL ||
  import.meta.env.NEXT_PUBLIC_SUPABASE_URL ||
  import.meta.env.NEXT_PUBLIC_STOK_TAKIP_SUPABASE_URL ||
  'https://dzvmosurhtwgpuamgnwd.supabase.co'

const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  import.meta.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  import.meta.env.NEXT_PUBLIC_STOK_TAKIP_SUPABASE_ANON_KEY ||
  'sb_publishable_pQ3adO7oWhDREICTi2Vzbw_VptXD2aT'

export const supabase = createClient(supabaseUrl, supabaseAnonKey)
