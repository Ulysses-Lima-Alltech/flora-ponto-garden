import { Capacitor } from '@capacitor/core'
import type { ReactNode } from 'react'
import './kiosk-portrait.css'

export function KioskViewport({ children }: { children: ReactNode }) {
  return <div className={`kiosk-viewport${Capacitor.isNativePlatform() ? ' kiosk-viewport--native' : ''}`}>{children}</div>
}
