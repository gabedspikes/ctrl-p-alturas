import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import pkg from './package.json' with { type: 'json' }

// Versión que queda registrada en client_errors: versión de package.json
// + fecha y hora del build (hora de Chile). Si VITE_APP_VERSION está
// definida en el hosting, se usa esa.
const buildStamp = new Date().toLocaleString('sv-SE', { timeZone: 'America/Santiago' })
  .slice(0, 16).replace(' ', '_')   // ej: 2026-11-26_09:10
process.env.VITE_APP_VERSION ||= `${pkg.version}+${buildStamp}`

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: '0.0.0.0'
  }
})