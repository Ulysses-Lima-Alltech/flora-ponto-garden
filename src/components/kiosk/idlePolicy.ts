export const INACTIVITY_LIMIT_MS = 90_000
export const WARNING_BEFORE_MS = 15_000

export function getIdleState(lastInteraction: number, now: number) {
  const remainingMs = Math.max(0, lastInteraction + INACTIVITY_LIMIT_MS - now)
  const phase = remainingMs === 0 ? 'expired' : remainingMs <= WARNING_BEFORE_MS ? 'warning' : 'active'
  return { phase, remainingMs } as const
}
