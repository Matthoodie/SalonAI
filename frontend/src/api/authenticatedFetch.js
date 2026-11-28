// Only the signed-in application binds this transport. Tokens stay in memory.
export function createAuthenticatedTransport({ fetchImpl = (...args) => globalThis.fetch(...args) } = {}) {
  let active = null
  const pending = new Set()
  const authError = () => Object.assign(new Error('Potrebna je ponovna prijava. / Please sign in again.'), { code: 'UNAUTHENTICATED', statusCode: 401 })
  const aborted = () => new DOMException('Request cancelled.', 'AbortError')
  function bind(getToken) {
    if (typeof getToken !== 'function') throw new TypeError('Token provider required.')
    for (const controller of pending) controller.abort()
    const binding = { getToken }
    active = binding
    return () => {
      if (active !== binding) return
      active = null
      for (const controller of pending) controller.abort()
    }
  }
  async function request(path, options = {}) {
    if (typeof path !== 'string' || !path.startsWith('/api/') || path.includes('\\') || !new URL(path, 'https://local.invalid').pathname.startsWith('/api/')) {
      throw new TypeError('Only local /api/ paths are allowed.')
    }
    const binding = active
    if (!binding) throw authError()
    const controller = new AbortController()
    const cancel = () => controller.abort()
    const assertCurrent = () => {
      if (controller.signal.aborted || active !== binding) throw aborted()
    }
    if (options.signal?.aborted) throw aborted()
    options.signal?.addEventListener('abort', cancel, { once: true })
    pending.add(controller)
    try {
      let token
      try { token = await binding.getToken() } catch { assertCurrent(); throw authError() }
      assertCurrent()
      if (typeof token !== 'string' || !token || /[\s,]/.test(token)) throw authError()
      const headers = new Headers(options.headers)
      headers.set('Authorization', `Bearer ${token}`)
      const response = await fetchImpl(path, { ...options, headers, signal: controller.signal, credentials: 'same-origin', cache: 'no-store', redirect: 'error' })
      assertCurrent()
      // Buffer while cancellation is still active; callers never receive an old
      // session's body after logout/account switching, including photo blobs.
      const bytes = await response.arrayBuffer()
      assertCurrent()
      const body = method => async () => {
        assertCurrent()
        const copy = new Response(bytes, { headers: response.headers })
        const result = await copy[method]()
        assertCurrent()
        return result
      }
      return { ok: response.ok, status: response.status, headers: response.headers,
        json: body('json'), text: body('text'), blob: body('blob'), arrayBuffer: body('arrayBuffer') }
    } finally {
      pending.delete(controller)
      options.signal?.removeEventListener('abort', cancel)
    }
  }
  return { bind, request }
}
const transport = createAuthenticatedTransport()
export const bindApiSession = transport.bind
export const authenticatedFetch = transport.request
