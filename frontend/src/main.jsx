import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Routes, Route, NavLink, Navigate, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './lib/auth'
import { IS_PHONE } from './lib/deviceMode'
import { prefetchSchoolYear } from './lib/schoolYear'
import AuthPage from './pages/AuthPage'
import './styles.css'
import InstallPrompt from './components/InstallPrompt'
import ErrorBoundary from './components/ErrorBoundary'
import { installGlobalErrorHandlers } from './lib/errorLog'
import { Sun, Moon } from 'lucide-react'

installGlobalErrorHandlers()

// ── Carga por partes ──────────────────────────────────────
// Cada página se descarga recién cuando se abre. Así el teléfono (modo
// escáner) solo baja el escáner, la pantalla del código y la calibración, y el
// computador no baja el escáner ni el detector de tarjetas salvo que entre a
// /scan. Lo común a todo (React, Supabase, inicio de sesión) va en el archivo
// principal.
//
// Si se publica una versión nueva mientras alguien tiene la página abierta,
// los archivos de la versión anterior ya no existen y la página no podría
// cargarse. En ese caso se recarga una vez para tomar la versión nueva.
const RELOAD_FLAG = 'chunk-reload'
function lazyPage(load) {
  return React.lazy(() => load()
    .then(mod => { sessionStorage.removeItem(RELOAD_FLAG); return mod })
    .catch(err => {
      if (!sessionStorage.getItem(RELOAD_FLAG)) {
        sessionStorage.setItem(RELOAD_FLAG, '1')
        window.location.reload()
        return new Promise(() => {})   // se queda cargando mientras recarga
      }
      sessionStorage.removeItem(RELOAD_FLAG)
      throw err                        // segundo intento fallido: lo muestra ErrorBoundary
    }))
}

// Escáner (solo teléfono)
const loadScanEntry   = () => import('./pages/ScanEntryPage')
const loadScanPage    = () => import('./pages/ScanPage')
const loadCameraSetup = () => import('./pages/CameraSetupPage')
const ScanEntryPage   = lazyPage(loadScanEntry)
const ScanPage        = lazyPage(loadScanPage)
const CameraSetupPage = lazyPage(loadCameraSetup)
// App del computador (solo computador)
const loadCourses       = () => import('./pages/CoursesPage')
const loadPresentations = () => import('./pages/PresentationsPage')
const loadSlideEditor   = () => import('./pages/SlideEditorPage')
const loadSession       = () => import('./pages/SessionPage')
const loadCards         = () => import('./pages/CardGeneratorPage')
const CoursesPage       = lazyPage(loadCourses)
const PresentationsPage = lazyPage(loadPresentations)
const SlideEditorPage   = lazyPage(loadSlideEditor)
const SessionPage       = lazyPage(loadSession)
const CardGeneratorPage = lazyPage(loadCards)

// ── Arranque en paralelo ──────────────────────────────────
// Sin esto, al abrir la app todo iba en fila: revisar la sesión → descargar
// la página → pedir el año escolar → pedir los datos. Ahora, apenas abre, se
// piden al mismo tiempo el código de la página que se está abriendo y el año
// escolar, mientras se revisa la sesión. (import() no descarga dos veces: lo
// que se pide aquí lo reutiliza la página.)
function preloadCurrentPage() {
  const path = window.location.pathname
  const load = IS_PHONE
    ? (/^\/scan\/camara/.test(path) ? loadCameraSetup : /^\/scan\/[^/]+/.test(path) ? loadScanPage : loadScanEntry)
    : path === '/' ? loadCourses
    : /^\/presentations\/[^/]+\/edit/.test(path) ? loadSlideEditor
    : path.startsWith('/presentations') ? loadPresentations
    : path.startsWith('/sessions/') ? loadSession
    : path.startsWith('/cards') ? loadCards
    : null
  load?.().catch(() => {})   // si falla, lazyPage lo maneja al mostrar la página
}
if (window.location.pathname !== '/auth') {
  preloadCurrentPage()
  if (!IS_PHONE) prefetchSchoolYear()   // el año escolar solo lo usan páginas del computador
}

function PageLoading() {
  return (
    <div style={{ minHeight:'100vh', background:'var(--bg)', display:'flex',
      alignItems:'center', justifyContent:'center', color:'var(--muted)' }}>
      Cargando…
    </div>
  )
}

// ── Protected route ───────────────────────────────────────
function Protected({ children }) {
  const { user } = useAuth()
  const location = useLocation()
  if (user === undefined) return (
    <div style={{ minHeight:'100vh', background:'var(--bg)', display:'flex',
      alignItems:'center', justifyContent:'center', color:'var(--muted)' }}>
      Loading…
    </div>
  )
  if (user === null)
    return <Navigate to="/auth" replace state={{ from: location.pathname + location.search }} />
  return children
}

// Aplica el modo guardado al cargar, también en páginas sin el menú
// (sesión, editor), que antes partían siempre en oscuro al abrirlas directo.
document.documentElement.setAttribute('data-theme', localStorage.getItem('theme') || 'dark')

// ── Nav layout ────────────────────────────────────────────
function Layout({ children }) {
  const { user, signOut } = useAuth()
  const [theme, setTheme] = React.useState(
    () => localStorage.getItem('theme') || 'dark'
  )
  React.useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    localStorage.setItem('theme', theme)
  }, [theme])

  return (
    <div className="app">
      <nav className="nav">
        <span className="nav-logo">◈ CTRL-ALT</span>
        <div className="nav-links">
          <NavLink to="/" end className={({isActive}) => isActive ? 'active' : ''}>Cursos</NavLink>
          <NavLink to="/presentations" className={({isActive}) => isActive ? 'active' : ''}>Slides</NavLink>
          <NavLink to="/cards" className={({isActive}) => isActive ? 'active' : ''}>Tarjetas</NavLink>
        </div>
        <div style={{ marginLeft:'auto', display:'flex', alignItems:'center', gap:'.75rem' }}>
          {/* Muestra el modo al que se cambia, con ícono + texto */}
          <button className="btn btn-ghost btn-sm"
            onClick={() => setTheme(t => t === 'dark' ? 'light' : 'dark')}
            title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            style={{ display:'inline-flex', alignItems:'center', gap:'.35rem', whiteSpace:'nowrap' }}>
            {theme === 'dark'
              ? <><Sun size={14}/> Modo claro</>
              : <><Moon size={14}/> Modo oscuro</>}
          </button>
          <span style={{ fontSize:'.75rem', color:'var(--muted)', maxWidth:180,
            overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
            {user?.email}
          </span>
          <button className="btn btn-ghost btn-sm" onClick={signOut} title="Cerrar sesión">
            Cerrar sesión
          </button>
        </div>
      </nav>
      <main className="main">{children}</main>
    </div>
  )
}

// ── Router ────────────────────────────────────────────────
function AppRoutes() {
  // Teléfono → solo el escáner. Computador → todo lo demás, sin el escáner.
  // Cada versión solo descarga sus propias páginas (ver lazyPage arriba).
  // El modo se decide por el tipo de dispositivo al abrir la página
  // (lib/deviceMode.js), no por el ancho de la ventana.

  // En el teléfono, apenas carga la pantalla del código se descarga el escáner
  // en segundo plano: al entrar a la sesión ya está listo, aunque la señal
  // del colegio esté lenta en ese momento.
  React.useEffect(() => {
    if (!IS_PHONE) return
    const idle = window.requestIdleCallback || (cb => setTimeout(cb, 1500))
    idle(() => { loadScanPage().catch(() => {}) })
  }, [])

  return (
    <AuthProvider>
      <React.Suspense fallback={<PageLoading />}>
      {IS_PHONE ? (
        <>
          <Routes>
            <Route path="/auth" element={<AuthGate />} />
            <Route path="/scan" element={<Protected><ScanEntryPage /></Protected>} />
            <Route path="/scan/camara" element={<Protected><CameraSetupPage /></Protected>} />
            <Route path="/scan/:sessionId" element={<Protected><ScanPage /></Protected>} />
            <Route path="*" element={<Navigate to="/scan" replace />} />
          </Routes>
          {/* Instalar la app en el teléfono: pantalla completa y la sesión queda guardada */}
          <InstallPrompt />
        </>
      ) : (
        <Routes>
          <Route path="/auth" element={<AuthGate />} />
          <Route path="/" element={<Protected><Layout><CoursesPage /></Layout></Protected>} />
          <Route path="/presentations" element={<Protected><Layout><PresentationsPage /></Layout></Protected>} />
          <Route path="/presentations/:id/edit" element={<Protected><SlideEditorPage /></Protected>} />
          <Route path="/sessions/:id" element={<Protected><SessionPage /></Protected>} />
          <Route path="/cards" element={<Protected><CardGeneratorPage /></Protected>} />
          {/* Las direcciones del escáner (/scan…) y cualquier otra llevan al inicio */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      )}
      </React.Suspense>
    </AuthProvider>
  )
}

function AuthGate() {
  const { user } = useAuth()
  const location = useLocation()
  const dest = location.state?.from || '/'
  if (user) return <Navigate to={dest} replace />
  return <AuthPage />
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <ErrorBoundary>
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  </ErrorBoundary>
)