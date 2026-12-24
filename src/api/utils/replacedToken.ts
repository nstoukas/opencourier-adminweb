// The token your own password change is replacing, or has replaced (spec 0108, AC-18). Kept in this tab's memory only.
let replaced: string | null = null

// Called before the change is sent: the server stops the old token before its answer gets here.
export function tokenIsBeingReplaced(token: string): void {
  replaced = token
}

// The change was refused, so the token is still the one in use.
export function tokenIsKept(): void {
  replaced = null
}

export function isReplacedToken(token: string): boolean {
  return token !== '' && token === replaced
}
