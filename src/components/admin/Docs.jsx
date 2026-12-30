// REN card and business card photos: loaded with the admin key, shown side by side, opened large to read the small print.
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { useLang } from '../../lib/i18n.jsx'
import { Btn, IcRotate, IcX } from './kit.jsx'

/** loadDoc(path) → Promise<object URL or null>, cached by the page. */
export const DocLoader = createContext(async () => null)

function useDoc(path) {
  const load = useContext(DocLoader)
  const [state, setState] = useState({ path: null, src: null, failed: false })
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!path) { setState({ path, src: null, failed: true }); return }
    let live = true
    setState({ path, src: null, failed: false })
    load(path).then(src => { if (live) setState({ path, src, failed: !src }) })
    return () => { live = false }
  }, [path, n])
  return { ...(state.path === path ? state : { src: null, failed: false }), retry: () => setN(x => x + 1) }
}

function Thumb({ path, label, onOpen }) {
  const { t } = useLang()
  const { src, failed, retry } = useDoc(path)
  return (
    <figure className="min-w-0">
      <figcaption className="mb-1.5 text-[13px] font-medium text-slate-700">{label}</figcaption>
      {src ? (
        <button type="button" onClick={onOpen} aria-label={t(`放大查看${label}`, `Open ${label} large`)}
          className="block w-full aspect-[1.586] overflow-hidden rounded-lg bg-slate-100 ring-1 ring-slate-200 hover:ring-2 hover:ring-blue-600 cursor-zoom-in">
          <img src={src} alt={label} className="h-full w-full object-contain" data-testid="admin-doc" />
        </button>
      ) : failed ? (
        <div className="grid aspect-[1.586] place-items-center rounded-lg bg-slate-100 p-3 text-center text-[13px] text-slate-700">
          <div>{t('照片读取不了', 'Photo did not load')}{path && <Btn v="quiet" className="mt-1 mx-auto flex" onClick={retry}>{t('重试', 'Retry')}</Btn>}</div>
        </div>
      ) : <div className="aspect-[1.586] rounded-lg bg-slate-200/70 animate-pulse" />}
    </figure>
  )
}

function Viewer({ docs, start, facts, onClose }) {
  const { t } = useLang()
  const ref = useRef(null)
  const [i, setI] = useState(start)
  const [turn, setTurn] = useState(0)
  const { src } = useDoc(docs[i].path)
  useEffect(() => { const d = ref.current; d.showModal(); return () => d.close() }, [])
  const side = turn % 2 !== 0
  return (
    <dialog ref={ref} onClose={onClose} onClick={e => { if (e.target === ref.current) onClose() }} aria-label={docs[i].label} data-testid="admin-viewer"
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-slate-950 text-white backdrop:bg-slate-950">
      <div className="flex h-full flex-col">
        <div className="flex items-center gap-1 p-2 sm:p-3">
          {docs.map((d, k) => (
            <button key={d.path} type="button" aria-pressed={k === i} onClick={() => { setI(k); setTurn(0) }}
              className={`h-10 rounded-lg px-3.5 text-[14px] font-medium ${k === i ? 'bg-white text-slate-900' : 'text-slate-200 hover:bg-white/10'}`}>{d.label}</button>
          ))}
          <div className="flex-1" />
          <button type="button" onClick={() => setTurn(x => (x + 1) % 4)} className="inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-[14px] text-slate-200 hover:bg-white/10"><IcRotate size={18} />{t('旋转', 'Rotate')}</button>
          <button type="button" onClick={onClose} aria-label={t('关闭', 'Close')} className="grid h-10 w-10 place-items-center rounded-lg text-slate-200 hover:bg-white/10"><IcX size={20} /></button>
        </div>
        <div className="relative min-h-0 flex-1 [container-type:size]">
          {src && <img src={src} alt={docs[i].label} style={{ transform: `translate(-50%,-50%) rotate(${turn * 90}deg)`, width: side ? '96cqh' : '96cqw', height: side ? '96cqw' : '96cqh' }}
            className="absolute left-1/2 top-1/2 max-w-none object-contain" />}
        </div>
        <dl className="flex flex-wrap gap-x-8 gap-y-1 border-t border-white/15 px-4 py-3 text-[14px]">
          {facts.map(([k, v]) => <div key={k} className="flex gap-2"><dt className="text-slate-300">{k}</dt><dd className="font-medium">{v}</dd></div>)}
        </dl>
      </div>
    </dialog>
  )
}

export function Docs({ agent }) {
  const { t } = useLang()
  const [open, setOpen] = useState(null)
  const docs = [{ path: agent.docs?.ren_card, label: t('REN 卡', 'REN card') }, { path: agent.docs?.business_card, label: t('名片', 'Business card') }]
  return (
    <>
      <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">
        {docs.map((d, i) => <Thumb key={i} {...d} onOpen={() => setOpen(i)} />)}
      </div>
      {open !== null && <Viewer docs={docs} start={open} onClose={() => setOpen(null)}
        facts={[[t('姓名', 'Name'), agent.name], ['REN', agent.ren], [t('公司', 'Agency'), agent.agency]]} />}
    </>
  )
}
