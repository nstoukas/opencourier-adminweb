import { PERSIST_KEY } from '@/redux/persistKey'

// What a token says about itself: whose it is, and when it was made (in seconds). Read only, never trusted: the server checks.
function readToken(token: string): { sub?: string; iat?: number } | null {
  try {
    // The middle part of a token is JSON in base64, with two characters changed so that it fits in an address.
    return JSON.parse(atob((token.split('.')[1] ?? '').replace(/-/g, '+').replace(/_/g, '/')))
  } catch {
    return null
  }
}

// The token this browser has saved. Every tab shares it.
function savedToken(): string | null {
  try {
    // redux-persist saves each slice as JSON inside JSON.
    const saved = JSON.parse(localStorage.getItem(`persist:${PERSIST_KEY}`) ?? '{}')
    return JSON.parse(saved.auth ?? '{}').accessToken ?? null
  } catch {
    return null
  }
}

// The same person's newer token, saved by another tab where they changed their password (spec 0108, AC-18), or null. Someone
// else's token is never taken over: this tab still shows what the first person may see.
export function newerTokenFromAnotherTab(mine: string | null | undefined): string | null {
  const saved = savedToken()
  if (!mine || !saved || saved === mine) return null
  const [ours, theirs] = [readToken(mine), readToken(saved)]
  if (!ours?.sub || ours.sub !== theirs?.sub) return null
  return (theirs.iat ?? 0) >= (ours.iat ?? 0) ? saved : null
}
