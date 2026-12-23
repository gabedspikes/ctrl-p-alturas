import { supabase } from './supabase'

// ── Orden de los cursos por edad ─────────────────────────
// Pre-Kinder, Kinder, 1° a 8° Básico, I a IV Medio.
// Cada curso se ordena por su propio curso (grade_level, p. ej. "Cuarto
// Básico"). Los niveles de course_levels agrupan dos cursos ("Primero y
// Segundo Básico"), así que solo con el nivel Segundo A quedaría antes que
// Primero B. La columna `orden` de course_levels (ver
// supabase/2026-12-orden-niveles.sql) ordena el filtro por nivel y sirve de
// respaldo si el nombre del curso no se reconoce.

const NUM_WORDS = {
  primero: 1, segundo: 2, tercero: 3, cuarto: 4,
  quinto: 5, sexto: 6, septimo: 7, setimo: 7, octavo: 8,
}
const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4 }

// Nombre → posición 1–14 ("Cuarto Básico" → 6, "1° Medio" → 11). 99 si no se reconoce.
export function rankFromName(name) {
  const n = String(name || '').toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')   // sin tildes
  if (/pre.?kinder|pre.?kinter|\bnt1\b/.test(n)) return 1
  if (/kinder|kinter|\bnt2\b/.test(n)) return 2
  const isBasico = /basic/.test(n)
  const isMedio  = /medi/.test(n)
  if (!isBasico && !isMedio) return 99
  let num = null
  const digit = n.match(/\b([1-8])\s*(°|º|o\b|ro\b|do\b|to\b|vo\b|mo\b|no\b)?/)
  if (digit) num = Number(digit[1])
  if (num == null) for (const [w, v] of Object.entries(NUM_WORDS)) if (n.includes(w)) { num = v; break }
  if (num == null && isMedio) { const r = n.match(/\b(iv|iii|ii|i)\b/); if (r) num = ROMAN[r[1]] }
  if (num == null) return 99
  return isBasico ? 2 + num : 10 + num
}

// Mapa level_id → posición, a partir de las filas de course_levels
export function levelOrderMap(levels) {
  const m = new Map()
  for (const l of levels || []) {
    m.set(l.id, Number.isFinite(l.orden) ? l.orden : rankFromName(l.name))
  }
  return m
}

export async function fetchLevelOrder() {
  const { data, error } = await supabase.from('course_levels').select('*')
  if (error) return { map: new Map(), levels: [], error }
  return { map: levelOrderMap(data), levels: data || [], error: null }
}

function courseRank(c, map) {
  const own = rankFromName(c?.grade_level || c?.name)
  if (own !== 99) return own
  if (c?.level_id != null && map.has(c.level_id)) return map.get(c.level_id)
  return 99
}

// Ordena cursos por nivel (edad), luego sección (A, B…), luego nombre
export function sortCourses(courses, map = new Map()) {
  return [...(courses || [])].sort((a, b) =>
    courseRank(a, map) - courseRank(b, map) ||
    String(a?.section || '').localeCompare(String(b?.section || ''), 'es', { numeric: true }) ||
    String(a?.name || '').localeCompare(String(b?.name || ''), 'es', { numeric: true }))
}

// Ordena los niveles para un filtro desplegable
export function sortLevels(levels) {
  const map = levelOrderMap(levels)
  return [...(levels || [])].sort((a, b) => map.get(a.id) - map.get(b.id) ||
    String(a.name).localeCompare(String(b.name), 'es'))
}
