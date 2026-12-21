import { Router } from 'express'
import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app'
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth'
import { FieldValue, getFirestore, type DocumentData } from 'firebase-admin/firestore'

export const customersRouter = Router()
const CONSENT_VERSION = '2026-12-05-v2'
const collection = 'customers_v2'

function adminApp() {
  const projectId = process.env.FIREBASE_PROJECT_ID
  if (process.env.FIREBASE_ENABLED !== 'true' || !projectId) throw new Error('Firebase not configured')
  return getApps().find(app => app.name === 'flora-enrichment') ??
    initializeApp({ credential: applicationDefault(), projectId }, 'flora-enrichment')
}

function profile(uid: string, data: DocumentData, email: string) {
  return {
    id: uid, firstName: String(data.firstName ?? ''), fullName: String(data.fullName ?? ''),
    phone: String(data.phone ?? ''), email, createdAt: String(data.createdAt ?? ''),
    marketingConsent: data.marketingConsent === true,
    preferences: { preferredCategories: [], preferredEnvironments: [], experienceLevel: 'beginner', hasPets: false, availableLight: '' },
    purchaseIds: [], tipIds: [],
  }
}

customersRouter.use(async (req, res, next) => {
  res.set('Cache-Control', 'no-store')
  const token = req.get('Authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1]
  if (!token) { res.status(401).json({ success: false }); return }
  let app
  try { app = adminApp() } catch { res.status(503).json({ success: false }); return }
  try {
    const identity = await getAuth(app).verifyIdToken(token, true)
    const provider = identity.firebase.sign_in_provider
    if (!identity.email || (provider !== 'password' && !(provider === 'google.com' && identity.email_verified))) {
      res.status(403).json({ success: false }); return
    }
    res.locals.identity = identity
  } catch {
    res.status(401).json({ success: false }); return
  }
  next()
})

customersRouter.get('/me', async (_req, res) => {
  const identity = res.locals.identity as DecodedIdToken
  if (!identity.email_verified) { res.status(403).json({ success: false }); return }
  try {
    const snapshot = await getFirestore(adminApp()).collection(collection).doc(identity.uid).get()
    if (!snapshot.exists) { res.status(404).json({ success: false, code: 'PROFILE_MISSING' }); return }
    res.json({ success: true, data: profile(identity.uid, snapshot.data()!, identity.email!) })
  } catch {
    console.error('[FLORA] Falha na leitura de perfil.')
    res.status(503).json({ success: false })
  }
})

customersRouter.post('/me', async (req, res) => {
  const identity = res.locals.identity as DecodedIdToken
  const { fullName, phone, marketingConsent, consentVersion } = req.body ?? {}
  if (typeof fullName !== 'string' || fullName.trim().length < 2 || fullName.trim().length > 80 ||
      typeof phone !== 'string' || !/^[1-9]{2}9[0-9]{8}$/.test(phone) ||
      typeof marketingConsent !== 'boolean' || consentVersion !== CONSENT_VERSION) {
    res.status(400).json({ success: false }); return
  }
  try {
    const db = getFirestore(adminApp())
    const ref = db.collection(collection).doc(identity.uid)
    await db.runTransaction(async tx => {
      const previous = await tx.get(ref)
      if (previous.exists) return
      tx.create(ref, {
        firstName: fullName.trim().split(/\s+/)[0], fullName: fullName.trim(),
        phone, whatsapp: '+55' + phone, email: identity.email,
        createdAt: new Date().toISOString(), createdAtServer: FieldValue.serverTimestamp(),
        source: identity.firebase.sign_in_provider === 'google.com' ? 'flora-mobile-google' : 'flora', marketingConsent, consentVersion,
        consentAt: marketingConsent ? FieldValue.serverTimestamp() : null,
        whatsappVerified: false,
        clubStatus: marketingConsent ? 'pending_verification' : 'not_enrolled',
      })
    })
    res.status(200).json({ success: true })
  } catch {
    console.error('[FLORA] Falha na gravação de perfil.')
    res.status(503).json({ success: false })
  }
})

customersRouter.post('/me/consent', async (req, res) => {
  const identity = res.locals.identity as DecodedIdToken
  if (!identity.email_verified) { res.status(403).json({ success: false }); return }
  const { marketingConsent, consentVersion } = req.body ?? {}
  if (typeof marketingConsent !== 'boolean' || consentVersion !== CONSENT_VERSION) {
    res.status(400).json({ success: false }); return
  }
  try {
    const db = getFirestore(adminApp())
    const ref = db.collection(collection).doc(identity.uid)
    const result = await db.runTransaction(async tx => {
      const snap = await tx.get(ref)
      if (!snap.exists) return null
      const data = snap.data()!
      if (data.marketingConsent !== marketingConsent) {
        tx.update(ref, { marketingConsent, consentVersion,
          consentAt: marketingConsent ? FieldValue.serverTimestamp() : (data.consentAt ?? null),
          consentRevokedAt: marketingConsent ? null : FieldValue.serverTimestamp(),
          clubStatus: marketingConsent ? 'pending_verification' : 'not_enrolled' })
      }
      return profile(identity.uid, { ...data, marketingConsent }, identity.email!)
    })
    if (!result) { res.status(404).json({ success: false }); return }
    res.json({ success: true, data: result })
  } catch {
    console.error('[FLORA] Falha ao atualizar consentimento.')
    res.status(503).json({ success: false })
  }
})

// Exclusao de conta (exigencia da Google Play e direito do titular na LGPD).
// Apaga o perfil em customers_v2 e o usuario do Firebase Auth. O ID token precisa
// ser recente (login nos ultimos 10 minutos) para evitar exclusao com sessao antiga.
const RECENT_LOGIN_SECONDS = 10 * 60
customersRouter.delete('/me', async (_req, res) => {
  const identity = res.locals.identity as DecodedIdToken
  if (Date.now() / 1000 - identity.auth_time > RECENT_LOGIN_SECONDS) {
    res.status(401).json({ success: false, code: 'REAUTH_REQUIRED' }); return
  }
  try {
    const app = adminApp()
    await getFirestore(app).collection(collection).doc(identity.uid).delete()
    try { await getAuth(app).deleteUser(identity.uid) }
    catch (error) { if ((error as { code?: string }).code !== 'auth/user-not-found') throw error }
    console.info('[FLORA] Conta excluida a pedido do titular.')
    res.json({ success: true })
  } catch {
    console.error('[FLORA] Falha ao excluir conta.')
    res.status(503).json({ success: false })
  }
})
