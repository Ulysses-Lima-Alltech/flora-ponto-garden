import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useKioskStore } from '../../store/useKioskStore'
import { TouchButton } from '../ui/TouchButton'

const INACTIVITY_LIMIT_MS = 90_000
const COUNTDOWN_SECONDS = 15
const WARNING_BEFORE_MS = COUNTDOWN_SECONDS * 1_000

export function InactivityController() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const isAccessPage = pathname === '/acesso' || pathname === '/clube'
  const activeCustomer = useKioskStore((state) => state.activeCustomer)
  const markInteraction = useKioskStore((state) => state.markInteraction)
  const endCustomerSession = useKioskStore((state) => state.endCustomerSession)
  const [isWarningVisible, setIsWarningVisible] = useState(false)
  const [secondsRemaining, setSecondsRemaining] = useState(COUNTDOWN_SECONDS)
  const [sessionCycle, setSessionCycle] = useState(0)
  const isWarningVisibleRef = useRef(false)

  useEffect(() => {
    if (isWarningVisible) document.getElementById('inactivity-continue')?.focus()
  }, [isWarningVisible])

  useEffect(() => {
    if (!activeCustomer && !isAccessPage) {
      isWarningVisibleRef.current = false
      return undefined
    }

    let inactivityTimer: number | undefined
    let countdownTimer: number | undefined
    let logoutTimer: number | undefined
    let countdownDeadline = 0

    const clearTimers = () => {
      if (inactivityTimer) window.clearTimeout(inactivityTimer)
      if (countdownTimer) window.clearInterval(countdownTimer)
      if (logoutTimer) window.clearTimeout(logoutTimer)
    }

    const endForInactivity = () => {
      clearTimers()
      isWarningVisibleRef.current = false
      setIsWarningVisible(false)
      endCustomerSession()
      navigate('/', { replace: true })
    }

    const showWarning = () => {
      const remaining = Math.ceil((countdownDeadline - Date.now()) / 1_000)
      if (remaining <= 0) { endForInactivity(); return }
      isWarningVisibleRef.current = true
      setSecondsRemaining(remaining)
      setIsWarningVisible(true)
      countdownTimer = window.setInterval(() => {
        const remaining = Math.ceil((countdownDeadline - Date.now()) / 1_000)
        if (remaining <= 0) {
          endForInactivity()
          return
        }
        setSecondsRemaining(remaining)
      }, 250)
    }

    const scheduleWarning = () => {
      clearTimers()
      countdownDeadline = useKioskStore.getState().lastInteraction + INACTIVITY_LIMIT_MS
      const remaining = countdownDeadline - Date.now()
      if (remaining <= 0) { endForInactivity(); return }
      logoutTimer = window.setTimeout(endForInactivity, remaining)
      if (remaining <= WARNING_BEFORE_MS) showWarning()
      else inactivityTimer = window.setTimeout(showWarning, remaining - WARNING_BEFORE_MS)
    }

    const onActivity = (event: Event) => {
      if (!event.isTrusted) return
      if (Date.now() >= countdownDeadline) { endForInactivity(); return }
      if (isWarningVisibleRef.current) return
      markInteraction()
      scheduleWarning()
    }

    const events = ['pointerdown', 'click', 'keydown', 'touchstart', 'wheel', 'input']
    events.forEach((eventName) => window.addEventListener(eventName, onActivity, { capture: true, passive: true }))
    // A new unauthenticated form starts its own idle period. Authenticated
    // navigation must not extend the deadline without actual interaction.
    if (!activeCustomer) markInteraction()
    scheduleWarning()
    const onVisibility = () => { if (document.hidden) endForInactivity() }
    const onPageHide = () => endForInactivity()
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onPageHide)

    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', onPageHide)
      clearTimers()
      events.forEach((eventName) => window.removeEventListener(eventName, onActivity, true))
    }
  }, [activeCustomer?.id, isAccessPage, endCustomerSession, markInteraction, navigate, sessionCycle])

  if ((!activeCustomer && !isAccessPage) || !isWarningVisible) return null

  const continueSession = () => {
    if (Date.now() - useKioskStore.getState().lastInteraction >= INACTIVITY_LIMIT_MS) {
      endSession()
      return
    }
    isWarningVisibleRef.current = false
    setIsWarningVisible(false)
    markInteraction()
    setSessionCycle((value) => value + 1)
  }

  const endSession = () => {
    isWarningVisibleRef.current = false
    endCustomerSession()
    setIsWarningVisible(false)
    navigate('/', { replace: true })
  }

  return <div className="inactivity-overlay" role="presentation"><section className="inactivity-modal" role="dialog" aria-modal="true" aria-labelledby="inactivity-title"><h2 id="inactivity-title">Você ainda está usando a Flora?</h2><p>Seu acesso será encerrado em {secondsRemaining} segundos para proteger suas informações.</p><div><TouchButton id="inactivity-continue" onClick={continueSession}>Continuar</TouchButton><TouchButton variant="secondary" onClick={endSession}>Encerrar acesso</TouchButton></div></section></div>
}
