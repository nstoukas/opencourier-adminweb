// Row 268 review: how a line names an admin, the same shape as the backend's `adminLabel`
// (src/domains/user/admin-label.ts): "Maria (maria@coop.gr)" when they set a display name, else the login alone.
// The name alone is free text anyone can pick, so the login keeps the line tied to one account (binding value 1).
// Null when there is neither, so the caller can show its own "an admin".
export function adminLabel(name: string | null | undefined, login: string | null | undefined): string | null {
  // `||`: a name of only spaces, or an empty login, counts as not set.
  const shownName = name?.trim() || null
  const shownLogin = login || null
  // A template literal (backticks) puts values inside a text with `${...}`.
  if (shownName && shownLogin) return `${shownName} (${shownLogin})`
  return shownName || shownLogin
}
