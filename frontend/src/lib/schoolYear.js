import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { logError } from './errorLog'

// Año escolar vigente, definido por el admin en la tabla school_years
// (función current_school_year()). Ya no depende del reloj del navegador:
// el 1 de enero no se "vacían" los cursos, y el admin decide cuándo pasar
// al año siguiente.
//
// Velocidad: el año cambia una vez al año, así que se recuerda en este equipo
// (localStorage). Las páginas parten de inmediato con el año guardado, sin
// esperar a Supabase, y en paralelo se consulta el año real: si el admin lo
// cambió, las páginas se actualizan solas.

const KEY = 'school-year'
let cached = readStored()      // año conocido (guardado o ya consultado)
let pending = null             // consulta en curso
let confirmed = false          // ya se consultó a Supabase en esta visita
const listeners = new Set()

function readStored() {
  try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return Number(v?.year) || null }
  catch { return null }
}
function store(year) {
  try { localStorage.setItem(KEY, JSON.stringify({ year })) } catch { /* sin storage */ }
}

export function fetchSchoolYear() {
  if (confirmed) return Promise.resolve(cached)
  if (!pending) {
    pending = supabase.rpc('current_school_year').then(({ data, error }) => {
      let year
      if (error || !data) {
        if (error) logError('current_school_year', error)
        year = cached || new Date().getFullYear()   // respaldo si falla o la función no existe
        // No queda confirmado: la consulta se repite cuando otra página la
        // pida. Pasa si se consultó antes de iniciar sesión (la función solo
        // la pueden llamar usuarios con sesión iniciada).
        pending = null
      } else {
        year = Number(data)
        store(year)
        confirmed = true
      }
      if (year !== cached) { cached = year; listeners.forEach(fn => fn(year)) }
      return year
    }, err => {
      logError('current_school_year', err)
      pending = null
      return cached || new Date().getFullYear()
    })
  }
  return pending
}

// Se llama al abrir la app (main.jsx) para que la consulta parta en paralelo
// con todo lo demás, no recién cuando la página la pide.
export function prefetchSchoolYear() { fetchSchoolYear() }

export function useSchoolYear() {
  const [year, setYear] = useState(cached)
  useEffect(() => {
    listeners.add(setYear)
    if (!confirmed) fetchSchoolYear().then(y => setYear(y))
    else if (cached !== year) setYear(cached)
    return () => listeners.delete(setYear)
  }, [])
  return year   // null solo la primera vez en un equipo, mientras carga
}
