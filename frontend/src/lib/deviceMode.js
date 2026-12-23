// ── ¿Teléfono o computador? ──────────────────────────────
// La app tiene dos versiones:
//   'phone'    → solo el escáner: pantalla del código, escáner y calibración.
//   'computer' → todo lo demás: cursos, alumnos, slides, tarjetas y la
//                presentación en el televisor. No incluye el escáner.
//
// Se decide por el tipo de dispositivo (no por el ancho de la ventana), así
// achicar la ventana del computador no lo cambia a modo teléfono. Los
// teléfonos se anuncian como "mobile" en el navegador. Las tablets (iPad,
// tablets Android) no lo hacen, y quedan como computador.
//
// Para forzar un modo en un equipo puntual (si la detección se equivoca),
// abrir la página con ?modo=telefono o ?modo=computador. Queda guardado en
// ese equipo; ?modo=auto vuelve a la detección automática.

const KEY = 'device-mode'

function detect() {
  if (navigator.userAgentData && typeof navigator.userAgentData.mobile === 'boolean') {
    return navigator.userAgentData.mobile ? 'phone' : 'computer'
  }
  return /Mobi|Android.+Mobile|iPhone|iPod|Windows Phone/i.test(navigator.userAgent) ? 'phone' : 'computer'
}

function readOverride() {
  try {
    const param = new URLSearchParams(window.location.search).get('modo')
    if (param === 'telefono') localStorage.setItem(KEY, 'phone')
    else if (param === 'computador') localStorage.setItem(KEY, 'computer')
    else if (param === 'auto') localStorage.removeItem(KEY)
    const v = localStorage.getItem(KEY)
    return v === 'phone' || v === 'computer' ? v : null
  } catch { return null }
}

// Se calcula una sola vez al abrir la página
export const DEVICE_MODE = readOverride() || detect()
export const IS_PHONE = DEVICE_MODE === 'phone'
