import { useEffect, useState, useSyncExternalStore } from 'react'
import { getAuth } from './portfolioApi.js'

export const AUTH_EVENT = 'mpi-auth-changed'
export const notifyAuth = () => window.dispatchEvent(new Event(AUTH_EVENT))

// Signed-in flag shared by every menu on the page, so they make one request between them.
// The last known answer is remembered so the label does not flip while the session loads.
const HINT = 'mpi-signed-in'
const subs = new Set()
let signedIn = false
try { signedIn = localStorage.getItem(HINT) === '1' } catch { /* storage blocked */ }
let started = false
let checkSeq = 0
function setSignedIn(next) {
  if (next === signedIn) return
  signedIn = next
  try { next ? localStorage.setItem(HINT, '1') : localStorage.removeItem(HINT) } catch { /* storage blocked */ }
  subs.forEach(fn => fn())
}
function checkSignedIn() {
  const cur = ++checkSeq
  getAuth().then(auth => { if (cur === checkSeq) setSignedIn(!!auth?.user) }).catch(() => { /* keep last known */ })
}
function subscribe(fn) {
  subs.add(fn)
  if (!started) {
    started = true
    window.addEventListener(AUTH_EVENT, checkSignedIn)
    checkSignedIn()
  }
  return () => subs.delete(fn)
}
/** Which button brought a signed-out visitor to the account page: 'signup', 'signin' or null. */
export function accountMode() {
  const mode = new URLSearchParams(window.location.hash.split('?')[1] || '').get('mode')
  return mode === 'signup' || mode === 'signin' ? mode : null
}
export const useSignedIn = () => useSyncExternalStore(subscribe, () => signedIn)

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
    return () => { live = false; window.removeEventListener(AUTH_EVENT, load) }
  }, [n])
  return { ...state, reload: () => setN(x => x + 1) }
}
