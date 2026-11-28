import { useLayoutEffect, useState } from 'react'
import { bindApiSession } from '../../api/authenticatedFetch.js'

export default function ApiSession({ getToken, children }) {
  const [ready, setReady] = useState(false)
  useLayoutEffect(() => {
    const release = bindApiSession(getToken)
    // Children mount only after the API transport has an active token provider.
    // Intentional one-time gate: effects in App must not run before binding.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReady(true)
    return release
  }, [getToken])
  return ready ? children : <p role="status">Učitavanje… / Loading…</p>
}
