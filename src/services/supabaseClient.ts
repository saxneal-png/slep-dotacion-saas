import { createClient, SupabaseClient } from '@supabase/supabase-js';

const isTestEnv =
  import.meta.env?.MODE === 'test' ||
  (typeof process !== 'undefined' && Boolean((process.env as any)?.VITEST));

export const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL ||
  (isTestEnv ? '' : 'https://rvvyjfgiwalqsdtpidxz.supabase.co');

// Clave pública anónima (Legacy JWT y nueva Publishable Key de Supabase)
export const SUPABASE_ANON_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  (isTestEnv
    ? ''
    : 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJ2dnlqZmdpd2FscXNkdHBpZHh6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMyODIxMDgsImV4cCI6MjEwODg1ODEwOH0.pOmloOsCiuvio12ypVnQYfI_SnqBbCRpAEnFmoEQw9M');

export const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  (isTestEnv ? '' : 'sb_publishable__Zg2jncC_unufwdJIIiEPg_mp40vyPM');

// Cliente principal Supabase (Navegador, React y Electron Renderer)
// En entorno de pruebas sin credenciales explícitas, no se inicializa con fallbacks de producción.
export const supabase: SupabaseClient =
  SUPABASE_URL && (SUPABASE_ANON_KEY || SUPABASE_PUBLISHABLE_KEY)
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY || SUPABASE_PUBLISHABLE_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      })
    : (null as unknown as SupabaseClient);

export function isSupabaseEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  if (isTestEnv) return false;
  if (typeof process !== 'undefined' && (process.env as any)?.NODE_ENV === 'test') return false;
  if (typeof (globalThis as any).__vitest_environment__ !== 'undefined' || typeof (globalThis as any).vi !== 'undefined') return false;
  return Boolean(SUPABASE_URL && (SUPABASE_ANON_KEY || SUPABASE_PUBLISHABLE_KEY));
}
