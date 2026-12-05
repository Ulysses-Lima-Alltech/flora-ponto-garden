import { Capacitor, registerPlugin } from '@capacitor/core'
import { isMobileApp } from './appVariant'

const nativeGoogle = registerPlugin<{
  signIn(options: { clientId: string }): Promise<{ idToken: string }>
  clearState(): Promise<void>
}>('FloraGoogleAuth')

export const canUseGoogle = isMobileApp && Capacitor.getPlatform() === 'android'
export async function getGoogleIdToken() {
  if (!canUseGoogle) throw new Error('Google disponível apenas no aplicativo Android pessoal.')
  const clientId = import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID
  if (!clientId) throw new Error('Google não configurado.')
  return (await nativeGoogle.signIn({ clientId })).idToken
}
export async function clearGoogleState() {
  if (canUseGoogle) await nativeGoogle.clearState().catch(() => undefined)
}
