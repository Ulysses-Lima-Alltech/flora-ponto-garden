import { useEffect } from 'react'
import { isMobileApp } from '../../lib/appVariant'
import { getKioskAuth, isFirebaseConfigured } from '../../lib/firebaseClient'
import { restoreMobileProfile } from '../../features/customer-access/CustomerAccessService'
import { useKioskStore } from '../../store/useKioskStore'
import { onAuthStateChanged } from 'firebase/auth'

export function MobileSessionRestorer() {
  useEffect(() => {
    if (!isMobileApp || !isFirebaseConfigured) return
    const controller = new AbortController()
    let loading = false
    async function restore() {
      if (loading || controller.signal.aborted || useKioskStore.getState().activeCustomer) return
      loading = true
      try {
        const profile = await restoreMobileProfile(controller.signal)
        if (profile && !controller.signal.aborted && !useKioskStore.getState().activeCustomer) {
          useKioskStore.getState().startCustomerSession(profile)
        }
      } catch { /* Preserve Firebase login during temporary API/network failures. */ }
      finally { loading = false }
    }
    const unsubscribe = onAuthStateChanged(getKioskAuth(), user => {
      const state = useKioskStore.getState()
      if (!user && state.activeCustomer) state.endCustomerSession()
    })
    void restore()
    const onVisible = () => { if (!document.hidden) void restore() }
    window.addEventListener('online', onVisible)
    document.addEventListener('visibilitychange', onVisible)
    const retry = window.setInterval(onVisible, 30_000)
    return () => {
      controller.abort()
      unsubscribe()
      window.clearInterval(retry)
      window.removeEventListener('online', onVisible)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])
  return null
}
