import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useKioskStore } from '../../store/useKioskStore'
import { TouchButton } from '../ui/TouchButton'
import { INACTIVITY_LIMIT_MS, WARNING_BEFORE_MS, getIdleState } from './idlePolicy'

export function InactivityController() {
  const navigate = useNavigate()
  const navigateRef = useRef(navigate)
  useLayoutEffect(() => { navigateRef.current = navigate }, [navigate])

  const { pathname } = useLocation()
  const customerId = useKioskStore(state => state.activeCustomer?.id)
  const hasAnonymousJourney = useKioskStore(state =>
    state.viewedProductIds.length > 0 || state.comparisonPlantIds.length > 0 || state.orderItems.length > 0)
  const isAccessPage = pathname === '/acesso' || pathname === '/clube'
  // An anonymous visitor who walks away must not leave their journey for the next person.
  const isAnonymousJourney = pathname !== '/' || hasAnonymousJourney
  // Each key stays unchanged across routes, so navigation alone never restarts the deadline.
  const monitorKey = customerId ? 'customer:' + customerId : isAccessPage ? 'form' : isAnonymousJourney ? 'anonymous' : null
  const [secondsRemaining, setSecondsRemaining] = useState<number | null>(null)
  const reconcileRef = useRef<() => void>(() => {})
  const warning = monitorKey !== null && secondsRemaining !== null

  useEffect(() => {
    if (!warning) return
    const shell = document.querySelector<HTMLElement>('.kiosk-shell')
    const previousInert = shell?.inert ?? false
    if (shell) shell.inert = true
    document.getElementById('inactivity-continue')?.focus()
    return () => { if (shell) shell.inert = previousInert }
  }, [warning])

  useEffect(() => {
    setSecondsRemaining(null)
    if (!monitorKey) return

    const store = useKioskStore.getState
    // Without a customer, no listener was counting interactions: start the deadline now.
    if (monitorKey === 'form' || monitorKey === 'anonymous') store().markInteraction()
    let timer: number | undefined
    let stopped = false

    function clearTimer() {
      if (timer !== undefined) window.clearTimeout(timer)
      timer = undefined
    }
    function endForInactivity() {
      if (stopped) return
      stopped = true
      clearTimer()
      setSecondsRemaining(null)
      store().endCustomerSession()
      navigateRef.current('/', { replace: true })
    }
    function reconcile() {
      if (stopped) return
      clearTimer()
      const state = getIdleState(store().lastInteraction, Date.now())
      if (state.phase === 'expired') { endForInactivity(); return }
      if (state.phase === 'warning') {
        setSecondsRemaining(Math.ceil(state.remainingMs / 1_000))
        timer = window.setTimeout(reconcile, Math.min(250, state.remainingMs))
      } else {
        setSecondsRemaining(null)
        timer = window.setTimeout(reconcile, state.remainingMs - WARNING_BEFORE_MS)
      }
    }
    reconcileRef.current = reconcile

    function onActivity(event: Event) {
      if (stopped || !event.isTrusted) return
      const state = getIdleState(store().lastInteraction, Date.now())
      if (state.phase === 'expired') { endForInactivity(); return }
      // During the modal, only an explicit Continue extends the session.
      if (state.phase === 'warning') { reconcile(); return }
      if (event.type === 'touchmove' && Date.now() - store().lastInteraction < 250) return
      store().markInteraction()
      reconcile()
    }
    const events = ['pointerdown', 'pointerup', 'click', 'keydown', 'touchstart', 'touchmove', 'wheel', 'input']
    events.forEach(event => window.addEventListener(event, onActivity, { capture: true, passive: true }))

    // A native scanner or switching tabs can temporarily hide the WebView.
    // Visibility is not logout; check the same deadline when it becomes visible.
    const onVisibility = () => { if (!document.hidden) reconcile() }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pageshow', reconcile)
    // Actual document exit/reload: don't retain a kiosk identity in a cached page.
    const onPageHide = () => {
      stopped = true
      clearTimer()
      store().endCustomerSession()
      setSecondsRemaining(null)
    }
    window.addEventListener('pagehide', onPageHide)
    reconcile()

    return () => {
      stopped = true
      clearTimer()
      reconcileRef.current = () => {}
      events.forEach(event => window.removeEventListener(event, onActivity, true))
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pageshow', reconcile)
      window.removeEventListener('pagehide', onPageHide)
    }
  }, [monitorKey])

  const endSession = () => {
    useKioskStore.getState().endCustomerSession()
    setSecondsRemaining(null)
    navigateRef.current('/', { replace: true })
  }
  const continueSession = () => {
    const state = useKioskStore.getState()
    if (Date.now() - state.lastInteraction >= INACTIVITY_LIMIT_MS) { endSession(); return }
    state.markInteraction()
    setSecondsRemaining(null)
    reconcileRef.current()
  }

  if (!warning) return null
  const isVisitor = monitorKey === 'anonymous'
  return (
    <div className="inactivity-overlay" role="presentation">
      <section className="inactivity-modal" role="alertdialog" aria-modal="true" aria-labelledby="inactivity-title" aria-describedby="inactivity-description">
        <h2 id="inactivity-title">Você ainda está usando a Flora?</h2>
        <p id="inactivity-description">{isVisitor
          ? `A Flora voltará ao início em ${secondsRemaining} segundos.`
          : `Seu acesso será encerrado em ${secondsRemaining} segundos para proteger suas informações.`}</p>
        <div>
          <TouchButton id="inactivity-continue" onClick={continueSession}>Continuar</TouchButton>
          <TouchButton variant="secondary" onClick={endSession}>{isVisitor ? 'Voltar ao início' : 'Encerrar acesso'}</TouchButton>
        </div>
      </section>
    </div>
  )
}
