import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

export const STOREFRONT_BASE_URL =
  (import.meta.env.VITE_STOREFRONT_BASE_URL as string) || 'https://glo-indol-gamma.vercel.app';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);