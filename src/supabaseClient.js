import { createClient } from '@supabase/supabase-js'

// Substitua com os dados do SEU projeto (pegue no Supabase em Project Settings > API)
const supabaseUrl = 'https://xoailcixsbndsiouqyze.supabase.co'
const supabaseKey = 'sb_publishable_3FGpoIxR4k7tW8mVd1whMQ_bnNDNxCx'

export const supabase = createClient(supabaseUrl, supabaseKey)