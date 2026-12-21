import { Capacitor } from '@capacitor/core'
import type { ReactNode } from 'react'
import { isTotemApp } from '../../lib/appVariant'
import './kiosk-portrait.css'

export function KioskViewport({ children }: { children: ReactNode }) {
  return <div className={`kiosk-viewport${Capacitor.isNativePlatform() ? ' kiosk-viewport--native' : ''}${isTotemApp ? ' kiosk-viewport--totem' : ''}`}>{children}</div>
}
