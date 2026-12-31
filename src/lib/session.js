import { useEffect, useState } from 'react'
import { getAuth } from './portfolioApi.js'

export const AUTH_EVENT = 'mpi-auth-changed'
export const notifyAuth = () => window.dispatchEvent(new Event(AUTH_EVENT))

export function useSession() {
  const [state, setState] = useState({ loading: true, auth: null, error: false })
  const [n, setN] = useState(0)
  useEffect(() => {
    let live = true
    let seq = 0
    const load = () => {
      const cur = ++seq
      getAuth().then(auth => { if (live && cur === seq) setState({ loading: false, auth, error: false }) })
        .catch(() => { if (live && cur === seq) setState({ loading: false, auth: null, error: true }) })
    }
    load()
    window.addEventListener(AUTH_EVENT, load)
    return () => { live = false }
  }, [n])
  return { ...state, reload: () => setN(x => x + 1) }
}
