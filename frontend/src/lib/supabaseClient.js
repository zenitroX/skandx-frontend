import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env?.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env?.VITE_SUPABASE_ANON_KEY || '';

export const supabase =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          detectSessionInUrl: typeof window === 'undefined' ||
            new URLSearchParams(window.location.search).get('staff_invite') !== '1',
        },
      })
    : null;

export function createStaffInviteClient() {
  return supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          persistSession: false, autoRefreshToken: false, detectSessionInUrl: false,
          storageKey: 'skandx-staff-invite',
        },
      })
    : null;
}
