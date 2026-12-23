import { supabase } from './supabase'

// ── Copiar un Slides a otro curso ────────────────────────
// Crea un Slides nuevo con las mismas diapositivas. La copia es independiente:
// se edita, se ejecuta, se pausa y se archiva por su cuenta, con su propio
// curso.
//
// Las imágenes también se copian, a la carpeta del Slides nuevo
// (slide-images/slides/<id nuevo>/…). Si la copia usara las mismas imágenes,
// al borrar el original (que borra su carpeta) la copia se quedaría sin ellas.
//
// Si algo falla a medio camino, se borra lo que alcanzó a crearse: no queda
// un Slides a medias.

const BUCKET = 'slide-images'
const IMAGE_FIELDS = ['image_url', 'answer_a_image', 'answer_b_image', 'answer_c_image', 'answer_d_image']
const SLIDE_FIELDS = [
  'question_text', 'answer_a', 'answer_b', 'answer_c', 'answer_d',
  'answer_a_image', 'answer_b_image', 'answer_c_image', 'answer_d_image',
  'correct_answer', 'bg_color', 'image_url', 'text_scale', 'answer_layout',
]

// URL pública → ruta dentro del bucket ("slides/<id>/archivo.webp")
function bucketPath(url) {
  const marker = `/${BUCKET}/`
  const i = typeof url === 'string' ? url.indexOf(marker) : -1
  return i === -1 ? null : decodeURIComponent(url.slice(i + marker.length).split('?')[0])
}

/**
 * @param source      Slides original ({ id, title })
 * @param title       título de la copia
 * @param assignment  fila de teacher_courses de destino ({ id, course_id, subject_id })
 * @param teacherId   id del profesor
 * @returns id del Slides nuevo
 */
export async function copyPresentation({ source, title, assignment, teacherId }) {
  const { data: slides, error: e1 } = await supabase
    .from('slides').select('*').eq('presentation_id', source.id).order('slide_order')
  if (e1) throw e1

  const { data: created, error: e2 } = await supabase.from('presentations').insert({
    title,
    teacher_id:        teacherId,
    course_id:         assignment.course_id,
    subject_id:        assignment.subject_id,
    teacher_course_id: assignment.id,
  }).select('id').single()
  if (e2) throw e2
  const newId = created.id

  const copiedPaths = []
  try {
    // 1. Copiar las imágenes que están en la carpeta del Slides original
    const srcPrefix = `slides/${source.id}/`
    const urlMap = new Map()
    for (const s of slides || []) for (const f of IMAGE_FIELDS) {
      const url = s[f]
      const path = bucketPath(url)
      if (!path || !path.startsWith(srcPrefix) || urlMap.has(url)) continue
      const dest = `slides/${newId}/${path.slice(srcPrefix.length)}`
      const { error } = await supabase.storage.from(BUCKET).copy(path, dest)
      if (error) throw error
      copiedPaths.push(dest)
      urlMap.set(url, supabase.storage.from(BUCKET).getPublicUrl(dest).data.publicUrl)
    }

    // 2. Crear las diapositivas, en el mismo orden, en una sola transacción
    if (slides?.length) {
      const payload = slides.map(s => {
        const row = {}
        for (const f of SLIDE_FIELDS) row[f] = urlMap.get(s[f]) ?? s[f]
        return row
      })
      const { error } = await supabase.rpc('save_slides', { p_presentation_id: newId, p_slides: payload })
      if (error) throw error
    }
    return newId
  } catch (err) {
    // Deshacer: imágenes copiadas y el Slides nuevo (sus diapositivas se borran con él)
    if (copiedPaths.length) await supabase.storage.from(BUCKET).remove(copiedPaths).catch(() => {})
    await supabase.from('presentations').delete().eq('id', newId)
    throw err
  }
}
