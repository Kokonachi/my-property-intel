import { Component } from 'react'

/** Last line of defence: a crash in one page shows a way back instead of a blank screen. */
export default class ErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { err: null } }
  static getDerivedStateFromError(err) { return { err } }
  componentDidCatch(err) { try { console.error('[page crash]', err) } catch { /* ignore */ } }
  componentDidUpdate(prev) { if (prev.resetKey !== this.props.resetKey && this.state.err) this.setState({ err: null }) }
  render() {
    if (!this.state.err) return this.props.children
    const zh = (document.documentElement.lang || '').startsWith('zh')
    const reset = () => {
      // A bad saved setting must not keep the site broken after reload.
      try { ['mpi-holder', 'mpi-loan'].forEach(k => localStorage.removeItem(k)) } catch { /* ignore */ }
      window.location.hash = '#/'
      window.location.reload()
    }
    return (
      <div className="min-h-screen grid place-items-center bg-slate-50 px-6" data-testid="crash-fallback">
        <div className="max-w-sm text-center">
          <h1 className="text-[20px] font-semibold text-slate-900">{zh ? '这个页面没能显示出来' : 'This page could not be shown'}</h1>
          <p className="mt-2 text-[14px] text-slate-600">{zh ? '可能是浏览器不支持某个功能。点下面的按钮回到首页再试。' : 'Your browser may not support a feature it needs. Go back to the home page and try again.'}</p>
          <button type="button" onClick={reset} className="mt-4 h-11 px-6 rounded-full bg-slate-900 text-white text-[14px] font-medium">{zh ? '回到首页' : 'Back to home'}</button>
        </div>
      </div>
    )
  }
}
