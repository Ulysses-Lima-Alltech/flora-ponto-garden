import { EmailAuthProvider, GoogleAuthProvider, reauthenticateWithCredential, signInWithCredential, createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signOut, type User } from 'firebase/auth'
import { existingKioskAuth, getKioskAuth } from '../../lib/firebaseClient'
import { isMobileApp } from '../../lib/appVariant'
import { getGoogleIdToken, clearGoogleState } from '../../lib/nativeGoogle'
import type { CustomerAccount, CustomerPurchase, NewCustomerInput, PersonalizedTip } from '../../types/customer'

const baseUrl = (import.meta.env.VITE_FLORA_API_URL || 'http://127.0.0.1:3001').replace(/\/+$/, '')
const CONSENT_VERSION = '2026-12-05-v2'
let busy = false
let generation = 0

export class CustomerAccessError extends Error {
  readonly code: string
  constructor(code: string, message: string) { super(message); this.code = code }
}
function check(signal: AbortSignal, epoch: number) {
  if (signal.aborted || epoch !== generation) throw new DOMException('Cancelado', 'AbortError')
}
async function profileRequest(user: User, path: string, signal: AbortSignal, body?: object, method?: 'DELETE') {
  const token = await user.getIdToken(method === 'DELETE')
  signal.throwIfAborted()
  const response = await fetch(baseUrl + '/api/customers/me' + path, {
    method: method ?? (body ? 'POST' : 'GET'),
    headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]), cache: 'no-store',
  })
  const payload = await response.json().catch(() => null)
  if (response.status === 404 && payload?.code === 'PROFILE_MISSING') throw new CustomerAccessError('profile-missing', 'Complete seu cadastro para continuar.')
  if (!response.ok || payload?.success !== true) throw new CustomerAccessError('backend', 'Não foi possível acessar o cadastro agora. Tente novamente.')
  return payload as { success: true; data?: CustomerAccount }
}
async function withAuth<T>(signal: AbortSignal, task: (epoch: number) => Promise<T>, retain = false): Promise<T> {
  if (busy) throw new CustomerAccessError('busy', 'Aguarde a operação anterior terminar.')
  busy = true
  const epoch = generation
  let keep = false
  try {
    check(signal, epoch)
    const result = await task(epoch)
    check(signal, epoch)
    keep = retain
    return result
  } finally {
    try { const auth = existingKioskAuth(); if (!keep && auth) await signOut(auth) }
    finally { busy = false }
  }
}
export async function endAuthSession() {
  generation++
  const auth = existingKioskAuth()
  if (auth) await signOut(auth)
  if (isMobileApp) await clearGoogleState()
}
export async function restoreMobileProfile(signal: AbortSignal): Promise<CustomerAccount | null> {
  if (!isMobileApp || busy) return null
  const epoch = generation
  const auth = getKioskAuth()
  await auth.authStateReady()
  if (busy || signal.aborted || epoch !== generation) return null
  const user = auth.currentUser
  if (!user?.emailVerified) return null
  const result = await profileRequest(user, '', signal)
  check(signal, epoch)
  return auth.currentUser?.uid === user.uid ? result.data ?? null : null
}
export const customerAccessService = {
  loginGoogle(signal: AbortSignal) {
    return withAuth(signal, async epoch => {
      const token = await getGoogleIdToken()
      check(signal, epoch)
      const { user } = await signInWithCredential(getKioskAuth(), GoogleAuthProvider.credential(token))
      check(signal, epoch)
      if (!user.emailVerified) throw new CustomerAccessError('email-unverified', 'Conta Google sem e-mail confirmado.')
      try {
        const result = await profileRequest(user, '', signal)
        return result.data ?? null
      } catch (error) {
        if (error instanceof CustomerAccessError && error.code === 'profile-missing') return null
        throw error
      }
    }, true)
  },
  completeGoogleProfile(input: Pick<NewCustomerInput, 'fullName' | 'phone' | 'marketingConsent'>, signal: AbortSignal) {
    return withAuth(signal, async epoch => {
      const user = getKioskAuth().currentUser
      if (!isMobileApp || !user?.emailVerified || !user.providerData.some(p => p.providerId === 'google.com')) throw new CustomerAccessError('session', 'Entre novamente com o Google.')
      await profileRequest(user, '', signal, { ...input, consentVersion: CONSENT_VERSION })
      check(signal, epoch)
      const result = await profileRequest(user, '', signal)
      if (!result.data) throw new CustomerAccessError('backend', 'Cadastro indisponível.')
      return result.data
    }, true)
  },
  login(email: string, password: string, signal: AbortSignal) {
    return withAuth(signal, async epoch => {
      const { user } = await signInWithEmailAndPassword(getKioskAuth(), email, password)
      check(signal, epoch)
      if (!user.emailVerified) throw new CustomerAccessError('email-unverified', 'Confirme seu e-mail antes de entrar. Você pode reenviar a confirmação abaixo.')
      const result = await profileRequest(user, '', signal)
      if (!result.data) throw new CustomerAccessError('backend', 'Cadastro indisponível.')
      return result.data
    }, true)
  },
  register(input: NewCustomerInput, signal: AbortSignal, complete = false) {
    return withAuth(signal, async epoch => {
      const auth = getKioskAuth()
      const { user } = complete
        ? await signInWithEmailAndPassword(auth, input.email, input.password)
        : await createUserWithEmailAndPassword(auth, input.email, input.password)
      check(signal, epoch)
      if (complete && !user.emailVerified) throw new CustomerAccessError('email-unverified', 'Confirme seu e-mail antes de completar o cadastro.')
      await profileRequest(user, '', signal, { fullName: input.fullName, phone: input.phone, marketingConsent: input.marketingConsent, consentVersion: CONSENT_VERSION })
      check(signal, epoch)
      if (user.emailVerified) return { verified: true, sent: false }
      let sent = false
      try { await sendEmailVerification(user); sent = true } catch { /* resend available */ }
      return { verified: false, sent }
    })
  },
  resend(email: string, password: string, signal: AbortSignal) {
    return withAuth(signal, async epoch => {
      const { user } = await signInWithEmailAndPassword(getKioskAuth(), email, password)
      check(signal, epoch)
      if (!user.emailVerified) await sendEmailVerification(user)
    })
  },
  async resetPassword(email: string) {
    try { await sendPasswordResetEmail(getKioskAuth(), email) }
    catch (err) { if ((err as { code?: string }).code !== 'auth/user-not-found') throw err }
  },
  async setConsent(marketingConsent: boolean, signal: AbortSignal) {
    const user = getKioskAuth().currentUser
    if (!user) throw new CustomerAccessError('session', 'Entre novamente para continuar.')
    const result = await profileRequest(user, '/consent', signal, { marketingConsent, consentVersion: CONSENT_VERSION })
    if (!result.data) throw new CustomerAccessError('backend', 'Não foi possível atualizar sua preferência.')
    return result.data
  },
  /** Google account? Then deletion re-confirms with Google instead of a password. */
  usesGoogle() {
    return Boolean(existingKioskAuth()?.currentUser?.providerData.some(p => p.providerId === 'google.com'))
  },
  async deleteAccount(password: string, signal: AbortSignal) {
    const user = getKioskAuth().currentUser
    if (!user?.email) throw new CustomerAccessError('session', 'Entre novamente para excluir sua conta.')
    if (user.providerData.some(p => p.providerId === 'google.com')) {
      const token = await getGoogleIdToken()
      signal.throwIfAborted()
      await reauthenticateWithCredential(user, GoogleAuthProvider.credential(token))
    } else {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password))
    }
    signal.throwIfAborted()
    await profileRequest(user, '', signal, undefined, 'DELETE')
    await endAuthSession().catch(() => undefined)
  },
  async getPurchases(_customerId: string): Promise<CustomerPurchase[]> { return [] },
  async getPersonalizedTips(_customerId: string): Promise<PersonalizedTip[]> { return [] },
}
export function accessErrorMessage(error: unknown) {
  if (error instanceof CustomerAccessError) return error.message
  const code = (error as { code?: string } | null)?.code
  if (code === 'GOOGLE_CANCELLED') return 'Login Google cancelado.'
  if (code === 'GOOGLE_FAILED') return 'Não foi possível acessar a conta Google. Tente novamente ou use e-mail e senha.'
  if (code === 'auth/account-exists-with-different-credential') return 'Já existe uma conta com esse e-mail. Entre pelo método original.'
  if (code === 'auth/email-already-in-use') return 'Não foi possível criar esta conta. Se já possui cadastro, entre ou recupere sua senha.'
  if (['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email'].includes(code ?? '')) return 'E-mail ou senha inválidos.'
  if (code === 'auth/user-mismatch') return 'Use a mesma conta Google com que você entrou.'
  if (code === 'auth/requires-recent-login') return 'Por segurança, entre novamente e tente excluir de novo.'
  if (code === 'auth/weak-password') return 'Escolha uma senha mais forte.'
  if (code === 'auth/too-many-requests') return 'Muitas tentativas. Aguarde e tente novamente.'
  return 'Não foi possível concluir a operação agora. Tente novamente.'
}
