import { execFileSync } from 'node:child_process'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  if (command === 'build' && (mode === 'totem' || mode === 'mobile')) {
    const env = loadEnv(mode, process.cwd(), 'VITE_')
    const api = env.VITE_FLORA_API_URL?.trim().replace(/\/+$/, '')
    if (api !== 'https://flora-ponto-garden.onrender.com') {
      throw new Error('Build Android: configure VITE_FLORA_API_URL para a API HTTPS oficial do Flora (Render).')
    }
    if (env.VITE_SCAN_MODE !== (mode === 'totem' ? 'gertec' : 'camera')) {
      throw new Error('Modo do scanner incompatível com a variante Android.')
    }
    if (mode === 'mobile' && !env.VITE_GOOGLE_WEB_CLIENT_ID?.endsWith('.apps.googleusercontent.com')) {
      throw new Error('Build mobile: configure VITE_GOOGLE_WEB_CLIENT_ID com o ID OAuth Web do Firebase.')
    }
    for (const key of ['VITE_FIREBASE_API_KEY', 'VITE_FIREBASE_PROJECT_ID', 'VITE_FIREBASE_APP_ID', 'VITE_FIREBASE_AUTH_DOMAIN']) {
      if (!env[key]?.trim()) throw new Error('Build Android: configuracao ausente: ' + key)
    }
    if (env.VITE_FIREBASE_PROJECT_ID !== 'flora-ponto-garden') {
      throw new Error('Build Android: projeto Firebase incorreto.')
    }
  }
  const androidBuild = command === 'build' && (mode === 'mobile' || mode === 'totem')
  const stamp = androidBuild ? {
    variant: mode,
    scanner: mode === 'mobile' ? 'camera' : 'gertec',
    commit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  } : null
  return {
    plugins: [
      react(), tailwindcss(),
      {
        name: 'flora-android-build-stamp',
        generateBundle() {
          if (stamp) this.emitFile({ type: 'asset', fileName: 'flora-build.json', source: JSON.stringify(stamp, null, 2) })
        },
      },
    ],
  }
})
