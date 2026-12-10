import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://dzvmosurhtwgpuamgnwd.supabase.co'
const supabaseAnonKey = 'sb_publishable_pQ3adO7oWhDREICTi2Vzbw_VptXD2aT'

export const supabase = createClient(supabaseUrl, supabaseAnonKey)
