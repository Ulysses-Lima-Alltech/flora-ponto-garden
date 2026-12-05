import { Router } from 'express'
import { createHash } from 'node:crypto'
import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'

export const clubRouter = Router()
const CONSENT_VERSION = '2026-12-05-v1'
const WINDOW_MS = 60_000
const attempts = new Map<string, { count: number; until: number }>()

// Basic bounded per-process throttling. Add shared gateway rate limiting for production.
clubRouter.post('/registrations', async (req, res) => {
  res.set('Cache-Control', 'no-store')
  const now = Date.now()
  for (const [key, value] of attempts) if (value.until <= now) attempts.delete(key)
  const key = req.ip || 'unknown'
  let entry = attempts.get(key)
  if (!entry) {
    if (attempts.size >= 2000) {
      res.status(429).json({ success: false })
      return
    }
    entry = { count: 0, until: now + WINDOW_MS }
    attempts.set(key, entry)
  }
  if (++entry.count > 10) {
    res.status(429).json({ success: false })
    return
  }

  const { name, phone, consent, consentVersion } = req.body ?? {}
  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80 ||
      typeof phone !== 'string' || !/^[1-9]{2}9[0-9]{8}$/.test(phone) ||
      consent !== true || consentVersion !== CONSENT_VERSION) {
    res.status(400).json({ success: false, message: 'Dados de cadastro inválidos.' })
    return
  }

  try {
    const projectId = process.env.FIREBASE_PROJECT_ID
    if (process.env.FIREBASE_ENABLED !== 'true' || !projectId) throw new Error('Firebase not configured')
    const app = getApps().find(item => item.name === 'flora-enrichment') ??
      initializeApp({ credential: applicationDefault(), projectId }, 'flora-enrichment')
    const whatsapp = '+55' + phone
    const id = createHash('sha256').update(whatsapp).digest('hex')
    const doc = getFirestore(app).collection('club_registrations').doc(id)

    // create() is atomic; retries never duplicate or overwrite a previous consent.
    try {
      await doc.create({
        name: name.trim(),
        whatsapp,
        marketingConsent: true,
        consentVersion: CONSENT_VERSION,
        consentAt: FieldValue.serverTimestamp(),
        createdAt: FieldValue.serverTimestamp(),
        source: 'flora-kiosk',
        status: 'pending_verification',
      })
    } catch (error) {
      const code = (error as { code?: number | string } | null)?.code
      if (code !== 6 && code !== 'already-exists' && code !== 'ALREADY_EXISTS') throw error
    }
    // Same response for new and existing numbers to avoid disclosing registrations.
    res.status(202).json({ success: true })
  } catch {
    // Never log submitted personal data.
    console.error('[FLORA] Não foi possível salvar o cadastro do clube.')
    res.status(503).json({ success: false, message: 'Cadastro temporariamente indisponível.' })
  }
})
