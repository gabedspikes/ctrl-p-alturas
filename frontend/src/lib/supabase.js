import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY

// La sesión iniciada se guarda en el dispositivo (localStorage) y se renueva
// sola: el profesor no tiene que volver a iniciar sesión mientras no cierre
// sesión. Son los valores por defecto de Supabase; quedan escritos aquí para
// que nadie los cambie sin querer. No cambiar storageKey: cerraría la sesión
// de todos los dispositivos.
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,     // guardar la sesión al cerrar la app
    autoRefreshToken: true,   // renovarla antes de que venza
  },
})