import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CustomerAccountPanel } from '../components/access/CustomerAccountPanel'
import { PageHeader } from '../components/ui/PageHeader'
import { TouchButton } from '../components/ui/TouchButton'
import { getProductById } from '../data/products'
import type { Product } from '../types/catalog'
import { accessErrorMessage, CustomerAccessError, customerAccessService, endAuthSession } from '../features/customer-access/CustomerAccessService'
import { useKioskStore } from '../store/useKioskStore'
import { digitsOnly, formatBrazilianPhone } from '../utils/phone'
import { canUseGoogle } from '../lib/nativeGoogle'
import { getKioskAuth } from '../lib/firebaseClient'
import { isMobileApp } from '../lib/appVariant'
import './home-club.css'

type Mode = 'login' | 'register' | 'complete' | 'google-complete' | 'reset'

export function AccessPage({ club = false }: { club?: boolean }) {
  const navigate = useNavigate()
  const customer = useKioskStore(state => state.activeCustomer)
  const favoriteIds = useKioskStore(state => state.favoriteProductIds)
  const viewedIds = useKioskStore(state => state.viewedProductIds)
  const startSession = useKioskStore(state => state.startCustomerSession)
  const endSession = useKioskStore(state => state.endCustomerSession)
  const [mode, setMode] = useState<Mode>(club ? 'register' : 'login')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [consent, setConsent] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [canResend, setCanResend] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const pending = useRef<AbortController | null>(null)
  const live = useRef(true)

  useEffect(() => {
    live.current = true
    if (isMobileApp && canUseGoogle) {
      const auth = getKioskAuth()
      void auth.authStateReady().then(() => {
        const user = auth.currentUser
        if (live.current && !useKioskStore.getState().activeCustomer && user?.emailVerified && user.providerData.some(p => p.providerId === 'google.com')) {
          setMode('google-complete'); setName(user.displayName ?? ''); setEmail(user.email ?? '')
        }
      }).catch(() => undefined)
    }
    return () => { live.current = false; pending.current?.abort() }
  }, [])

  const clearSecrets = () => { setPassword(''); setConfirm(''); setShowPassword(false) }
  function changeMode(next: Mode) {
    setMode(next); clearSecrets(); setError(''); setNotice(''); setCanResend(false)
    setName(''); setPhone(''); setConsent(false)
  }
  function begin() {
    if (pending.current) return null
    const controller = new AbortController()
    pending.current = controller
    setBusy(true); setError(''); setNotice('')
    return controller
  }
  function finish(controller: AbortController) {
    if (pending.current === controller) pending.current = null
    if (live.current) setBusy(false)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const address = email.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) { setError('Informe um e-mail válido.'); return }
    if (mode !== 'reset' && mode !== 'google-complete' && !password) { setError('Informe sua senha.'); return }
    if (mode === 'register' || mode === 'complete' || mode === 'google-complete') {
      if (name.trim().length < 2 || !/^[1-9]{2}9[0-9]{8}$/.test(phone)) { setError('Informe seu nome e um WhatsApp válido com DDD.'); return }
      if (mode === 'register' && (password.length < 8 || password !== confirm)) { setError('Use pelo menos 8 caracteres e confirme a senha corretamente.'); return }
    }
    const controller = begin()
    if (!controller) return
    try {
      if (mode === 'reset') {
        await customerAccessService.resetPassword(address)
        if (!controller.signal.aborted) { changeMode('login'); setEmail(''); setNotice('Se o e-mail estiver cadastrado, você receberá as instruções para redefinir sua senha.'); }
      } else if (mode === 'google-complete') {
        const result = await customerAccessService.completeGoogleProfile({ fullName: name.trim(), phone, marketingConsent: consent }, controller.signal)
        if (!controller.signal.aborted) { startSession(result); clearSecrets(); setEmail('') }
      } else if (mode === 'login') {
        const result = await customerAccessService.login(address, password, controller.signal)
        if (controller.signal.aborted) { await endAuthSession(); return }
        startSession(result); clearSecrets(); setEmail(''); setCanResend(false)
        if (club) setNotice('Conta acessada. Você pode gerenciar seu cadastro no clube abaixo.')
      } else {
        const result = await customerAccessService.register({ fullName: name.trim(), phone, email: address, password, marketingConsent: consent }, controller.signal, mode === 'complete')
        if (!controller.signal.aborted) {
          changeMode('login'); setEmail('')
          setNotice(result.verified ? 'Cadastro concluído. Entre com seu e-mail e senha.' : result.sent ? 'Cadastro salvo! Confirme seu e-mail no celular e depois entre na Flora.' : 'Cadastro salvo. Entre com seu e-mail e senha para solicitar outra mensagem de confirmação.')
        }
      }
    } catch (err) {
      if (controller.signal.aborted) return
      if (err instanceof CustomerAccessError && err.code === 'profile-missing') {
        changeMode('complete'); setError(err.message)
      } else {
        setCanResend(err instanceof CustomerAccessError && err.code === 'email-unverified')
        setError(accessErrorMessage(err))
        clearSecrets()
      }
    } finally { finish(controller) }
  }

  async function loginGoogle() {
    const controller = begin()
    if (!controller) return
    try {
      const result = await customerAccessService.loginGoogle(controller.signal)
      if (controller.signal.aborted) return
      if (result) { startSession(result); clearSecrets(); setEmail(''); return }
      const user = getKioskAuth().currentUser
      changeMode('google-complete'); setName(user?.displayName ?? ''); setEmail(user?.email ?? '')
      setNotice('Complete seu cadastro com o WhatsApp para continuar.')
    } catch (err) { if (!controller.signal.aborted) setError(accessErrorMessage(err)) }
    finally { finish(controller) }
  }

  async function resend() {
    if (!email.trim() || !password) { setError('Digite novamente o e-mail e a senha para reenviar.'); return }
    const controller = begin()
    if (!controller) return
    try {
      await customerAccessService.resend(email.trim(), password, controller.signal)
      if (!controller.signal.aborted) { setNotice('Se necessário, uma nova confirmação foi solicitada. Confira seu e-mail.'); setCanResend(false) }
    } catch (err) { if (!controller.signal.aborted) setError(accessErrorMessage(err)) }
    finally { if (live.current) clearSecrets(); finish(controller) }
  }

  async function leave() {
    pending.current?.abort(); clearSecrets(); endSession()
    navigate('/', { replace: true })
  }

  async function updateConsent(value: boolean) {
    const controller = begin()
    if (!controller) return
    try {
      const result = await customerAccessService.setConsent(value, controller.signal)
      if (!controller.signal.aborted && useKioskStore.getState().activeCustomer?.id === result.id) {
        useKioskStore.setState({ activeCustomer: result })
        setNotice(value ? 'Interesse no clube registrado.' : 'Autorização para ofertas cancelada.')
      }
    } catch (err) { if (!controller.signal.aborted) setError(accessErrorMessage(err)) }
    finally { finish(controller) }
  }

  async function deleteAccount() {
    const google = customerAccessService.usesGoogle()
    if (!google && !password) { setDeleteError('Digite sua senha para confirmar a exclusão.'); return }
    const controller = begin()
    if (!controller) return
    setDeleteError('')
    try {
      await customerAccessService.deleteAccount(password, controller.signal)
      if (controller.signal.aborted) return
      clearSecrets(); setDeleting(false); endSession()
      navigate('/', { replace: true })
    } catch (err) {
      if (!controller.signal.aborted) { setDeleteError(accessErrorMessage(err)); clearSecrets() }
    } finally { finish(controller) }
  }

  const title = club ? 'Clube de descontos' : 'Meu acesso'
  if (customer) {
    const favorites = favoriteIds.map(getProductById).filter((item): item is Product => Boolean(item))
    const viewed = viewedIds.map(getProductById).filter((item): item is Product => Boolean(item))
    return <section className="content-page">
      <PageHeader title={title} />
      <div className="club-panel">
        <h2>Clube de descontos</h2>
        <p>{customer.marketingConsent ? 'Você autorizou o contato. A participação comercial depende da confirmação do WhatsApp.' : 'Receba ofertas exclusivas, novidades e convites para workshops.'}</p>
        <TouchButton disabled={busy} onClick={() => void updateConsent(!customer.marketingConsent)}>{customer.marketingConsent ? 'Cancelar autorização' : 'Quero receber ofertas'}</TouchButton>
        {notice && <p role="status">{notice}</p>}
        {error && <p className="club-error" role="alert">{error}</p>}
      </div>
      <CustomerAccountPanel customer={customer} purchases={[]} tips={[]} recommendedProducts={[]} favoriteProducts={favorites} viewedProducts={viewed} isLoading={false} onEndAccess={() => void leave()} />
      <div className="club-panel account-delete-panel">
        <h2>Excluir minha conta</h2>
        <p className="club-privacy">Apaga definitivamente seu login e seu cadastro (nome, e-mail, WhatsApp e autorizações). Essa ação não pode ser desfeita.</p>
        {!deleting
          ? <TouchButton type="button" variant="ghost" disabled={busy} onClick={() => { setDeleting(true); setDeleteError(''); clearSecrets() }}>Excluir minha conta</TouchButton>
          : <form autoComplete="off" onSubmit={event => { event.preventDefault(); void deleteAccount() }}>
            {customerAccessService.usesGoogle()
              ? <p>Para confirmar, escolha novamente sua conta Google.</p>
              : <label className="club-field">Sua senha<input required type="password" autoComplete="off" autoCapitalize="none" spellCheck={false} value={password} onChange={e => setPassword(e.target.value)} disabled={busy} /></label>}
            {deleteError && <p className="club-error" role="alert">{deleteError}</p>}
            <TouchButton type="submit" disabled={busy}>{busy ? 'Excluindo...' : 'Confirmar exclusão definitiva'}</TouchButton>
            <TouchButton type="button" variant="secondary" disabled={busy} onClick={() => { setDeleting(false); setDeleteError(''); clearSecrets() }}>Cancelar</TouchButton>
          </form>}
      </div>
    </section>
  }
  const registering = mode === 'register' || mode === 'complete' || mode === 'google-complete'
  return <section className="content-page">
    <PageHeader title={title} />
    <form className="club-panel auth-panel" autoComplete="off" onSubmit={submit}>
      <h2>{mode === 'reset' ? 'Recuperar senha' : (mode === 'complete' || mode === 'google-complete') ? 'Completar cadastro' : registering ? 'Crie sua conta' : 'Entre na sua conta'}</h2>
      <p>{registering ? 'Um cadastro para o Meu Acesso e o Clube de descontos.' : mode === 'reset' ? 'Receba as instruções no seu e-mail pessoal.' : 'Use seu e-mail e sua senha para acessar a Flora.'}</p>
      {registering && <>
        <label className="club-field">Nome completo<input required maxLength={80} minLength={2} value={name} onChange={e => setName(e.target.value)} disabled={busy} /></label>
        <label className="club-field">WhatsApp com DDD<input required type="tel" inputMode="tel" maxLength={15} value={formatBrazilianPhone(phone)} onChange={e => setPhone(digitsOnly(e.target.value))} disabled={busy} /></label>
      </>}
      <label className="club-field">E-mail<input readOnly={mode === 'google-complete'} required type="email" inputMode="email" autoCapitalize="none" spellCheck={false} value={email} onChange={e => setEmail(e.target.value)} disabled={busy} /></label>
      {mode !== 'reset' && mode !== 'google-complete' && <>
        <label className="club-field">Senha<input required type={showPassword ? 'text' : 'password'} autoComplete="off" autoCapitalize="none" spellCheck={false} value={password} onChange={e => setPassword(e.target.value)} disabled={busy} minLength={mode === 'register' ? 8 : undefined} /></label>
        {mode === 'register' && <label className="club-field">Confirmar senha<input required type={showPassword ? 'text' : 'password'} autoComplete="off" value={confirm} onChange={e => setConfirm(e.target.value)} disabled={busy} /></label>}
        <label className="club-consent"><input type="checkbox" checked={showPassword} onChange={e => setShowPassword(e.target.checked)} disabled={busy} /><span>Mostrar senha</span></label>
      </>}
      {registering && <>
        <label className="club-consent"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} disabled={busy} /><span>Autorizo o Ponto Garden a enviar ofertas, novidades e convites para workshops pelo WhatsApp. Posso cancelar quando quiser.</span></label>
        <p className="club-privacy">O cadastro é opcional. Você pode excluir sua conta a qualquer momento em Meu acesso.</p>
      </>}
      {error && <p className="club-error" role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      <TouchButton type="submit" disabled={busy}>{busy ? 'Aguarde...' : mode === 'reset' ? 'Enviar instruções' : registering ? 'Criar minha conta' : 'Entrar'}</TouchButton>
      {canUseGoogle && (mode === 'login' || mode === 'register') && <TouchButton type="button" variant="secondary" className="google-login-button" disabled={busy} onClick={() => void loginGoogle()}>Continuar com Google</TouchButton>}
      {mode === 'login' && <>
        {canResend && <TouchButton type="button" variant="secondary" disabled={busy} onClick={() => void resend()}>Reenviar confirmação de e-mail</TouchButton>}
        <TouchButton type="button" variant="ghost" disabled={busy} onClick={() => changeMode('reset')}>Esqueci minha senha</TouchButton>
        <TouchButton type="button" variant="secondary" disabled={busy} onClick={() => changeMode('register')}>Criar minha conta</TouchButton>
      </>}
      {mode !== 'login' && <TouchButton type="button" variant="secondary" disabled={busy} onClick={() => { if (mode === 'google-complete') endSession(); changeMode('login') }}>Já tenho conta / Voltar ao login</TouchButton>}
      <Link className="touch-button touch-button--ghost" to="/" onClick={() => { pending.current?.abort(); clearSecrets(); endSession() }}>Continuar sem acesso</Link>
    </form>
  </section>
}
