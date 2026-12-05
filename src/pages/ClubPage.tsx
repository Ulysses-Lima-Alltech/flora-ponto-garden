import { CheckCircle, MessageCircle } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { PageHeader } from '../components/ui/PageHeader'
import { TouchButton } from '../components/ui/TouchButton'
import { digitsOnly, formatBrazilianPhone } from '../utils/phone'
import './home-club.css'

const API_URL = (import.meta.env.VITE_FLORA_API_URL || 'http://127.0.0.1:3001').replace(/\/+$/, '')
const CONSENT_VERSION = '2026-12-05-v1'

export function ClubPage() {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [consent, setConsent] = useState(false)
  const [status, setStatus] = useState<'idle' | 'saving' | 'success'>('idle')
  const [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)

  useEffect(() => {
    let timer: number
    const resetTimer = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => navigate('/', { replace: true }), status === 'success' ? 15_000 : 90_000)
    }
    resetTimer()
    const events = ['pointerdown', 'keydown', 'input']
    events.forEach(event => window.addEventListener(event, resetTimer))
    return () => {
      window.clearTimeout(timer)
      events.forEach(event => window.removeEventListener(event, resetTimer))
    }
  }, [navigate, status])
  useEffect(() => () => request.current?.abort(), [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (request.current) return
    const firstName = name.trim()
    if (firstName.length < 2 || !/^[1-9]{2}9[0-9]{8}$/.test(phone) || !consent) {
      setError('Informe seu nome, um celular válido com DDD e autorize o contato.')
      return
    }
    const controller = new AbortController()
    request.current = controller
    const timer = window.setTimeout(() => controller.abort(), 15_000)
    setError('')
    setStatus('saving')
    try {
      const response = await fetch(API_URL + '/api/club/registrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: firstName, phone, consent: true, consentVersion: CONSENT_VERSION }),
        signal: controller.signal,
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok || payload?.success !== true) {
        throw new Error(response.status === 429 ? 'Muitas tentativas. Aguarde um pouco e tente novamente.' : 'Não foi possível salvar seu cadastro agora. Tente novamente.')
      }
      setName('')
      setPhone('')
      setConsent(false)
      setStatus('success')
    } catch (err) {
      setError(err instanceof Error && err.name !== 'AbortError' ? err.message : 'O cadastro não foi confirmado. Tente novamente.')
      setStatus('idle')
    } finally {
      window.clearTimeout(timer)
      request.current = null
    }
  }

  return <section className="content-page">
    <PageHeader title="Clube de descontos" />
    {status === 'success' ? <div className="club-panel club-panel--success" role="status">
      <CheckCircle aria-hidden="true" />
      <h2>Obrigado pelo interesse!</h2>
      <p>Recebemos sua solicitação. Em breve, o Ponto Garden poderá compartilhar novidades e ofertas pelo WhatsApp.</p>
      <TouchButton onClick={() => navigate('/', { replace: true })}>Voltar ao início</TouchButton>
    </div> : <form className="club-panel" autoComplete="off" onSubmit={submit}>
      <MessageCircle aria-hidden="true" size={40} color="var(--color-primary)" />
      <h2>Faça parte do nosso clube!</h2>
      <p>Cadastre seu WhatsApp para receber ofertas exclusivas, novidades e convites para workshops.</p>
      <label className="club-field">Seu nome
        <input required minLength={2} maxLength={80} value={name} onChange={event => setName(event.target.value)} placeholder="Como podemos chamar você?" disabled={status === 'saving'} />
      </label>
      <label className="club-field">WhatsApp com DDD
        <input required type="tel" inputMode="tel" maxLength={16} value={formatBrazilianPhone(phone)} onChange={event => setPhone(digitsOnly(event.target.value))} placeholder="(12) 99999-9999" disabled={status === 'saving'} />
      </label>
      <label className="club-consent">
        <input type="checkbox" required checked={consent} onChange={event => setConsent(event.target.checked)} disabled={status === 'saving'} />
        <span>Autorizo o Ponto Garden a utilizar meu nome e WhatsApp para enviar ofertas, novidades e convites para workshops. Posso cancelar a autorização a qualquer momento.</span>
      </label>
      <p className="club-privacy">O cadastro é opcional e não é necessário para usar o totem. Para solicitar a exclusão dos seus dados ou cancelar as mensagens, procure a equipe do Ponto Garden.</p>
      {error && <p className="club-error" role="alert">{error}</p>}
      <TouchButton type="submit" disabled={status === 'saving' || !consent}>{status === 'saving' ? 'Salvando...' : 'Quero participar'}</TouchButton>
      <TouchButton type="button" variant="secondary" onClick={() => navigate('/', { replace: true })}>Voltar ao início</TouchButton>
    </form>}
  </section>
}
