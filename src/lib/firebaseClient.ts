import { getApps, initializeApp } from 'firebase/app'
import { initializeAuth, inMemoryPersistence, indexedDBLocalPersistence, browserLocalPersistence, type Auth } from 'firebase/auth'

import { isMobileApp } from './appVariant'

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}
export const isFirebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId)
let auth: Auth | undefined
export function getKioskAuth(): Auth {
  if (!isFirebaseConfigured) throw new Error('Autenticação temporariamente indisponível.')
  if (!auth) {
    const app = getApps().find(item => item.name === 'flora-kiosk-auth') ?? initializeApp(config, 'flora-kiosk-auth')
    auth = initializeAuth(app, { persistence: isMobileApp ? [indexedDBLocalPersistence, browserLocalPersistence] : inMemoryPersistence })
  }
  return auth
}
export function existingKioskAuth() { return auth }
