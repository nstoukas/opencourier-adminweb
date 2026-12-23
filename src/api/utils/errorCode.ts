// The server's own code for a refusal (RESTAURANT_NEEDS_EMAIL and the like), or undefined: a thrown value can be anything.
export function errorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined
  const { code } = error as { code?: unknown }
  return typeof code === 'string' ? code : undefined
}

// True when the server found something wrong in what was typed (400), with no sentence of its own for it.
export function isBadInput(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { statusCode?: unknown }).statusCode === 400
}

// True when the server said there is no such record (404), and not only that it failed.
export function isNotFound(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { statusCode?: unknown }).statusCode === 404
}

// The HTTP status of a refusal, or undefined when no answer came. One the SDK could read has it in `statusCode`; one in a
// shape it does not know (a proxy's, for example) only in `response.status`.
export function httpStatus(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null) return undefined
  const { statusCode, response } = error as { statusCode?: number; response?: { status?: number } }
  return statusCode ?? response?.status
}
