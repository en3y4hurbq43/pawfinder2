import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_PAWFINDER_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_PAWFINDER_SUPABASE_KEY;

export const cloud = typeof window !== 'undefined' && url && key &&
  key.startsWith('sb_publishable_')
  ? createClient(url, key)
  : undefined;
