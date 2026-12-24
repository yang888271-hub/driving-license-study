import { useEffect, useRef, type ReactNode } from 'react'
import { ChevronLeft, Inbox, Minus, Plus, X } from 'lucide-react'
import { go } from './router'

export function Page({ title, back, actions, children }: { title: string; back?: string; actions?: ReactNode; children: ReactNode }) {
  useEffect(() => { document.title = `${title} · 면허 한 번에` }, [title])
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-10">
      <header className="sticky top-0 z-10 -mx-4 px-4 bg-page/88 backdrop-blur-md border-b border-transparent">
        <div className="flex items-center gap-1.5 min-h-14 py-1.5">
          {back && <button className="btn-icon -ml-2.5" onClick={() => go(back)} aria-label="뒤로"><ChevronLeft size={22} /></button>}
          <h1 className="text-[1.25rem] font-extrabold tracking-tight flex-1 min-w-0 truncate">{title}</h1>
          {actions}
        </div>
      </header>
      <div className="space-y-4 pt-2">{children}</div>
    </div>
  )
}

/** 점수를 도로 표지처럼: 합격은 파란 지시표지, 불합격은 빨간 테두리 제한표지 */
export function ScoreSign({ score, passed, size = 'md', label }: { score: number; passed: boolean; size?: 'sm' | 'md' | 'lg'; label?: string }) {
  const s = { sm: 'size-12 text-base border-[4.5px]', md: 'size-20 text-2xl border-[7px]', lg: 'size-28 text-4xl border-[10px]' }[size]
  return (
    <div role="img" aria-label={`${score}점 ${label ?? (passed ? '합격' : '불합격')}`}
      className={`${s} shrink-0 rounded-full grid place-items-center font-extrabold tabular-nums tracking-tight shadow-sm ${passed ? 'bg-[#0d5bd7] text-white border-[#0d5bd7] ring-2 ring-inset ring-white/75' : 'bg-white text-[#121a24] border-[#d4262f]'}`}>
      {score}
    </div>
  )
}

/** 차선 모양 진행 막대 */
export function Lane({ value, label, dark }: { value: number; label: string; dark?: boolean }) {
  const v = Math.max(0, Math.min(100, value))
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}
      className={`relative h-1.5 overflow-hidden rounded-full`}>
      <div className={`lanes absolute inset-0 ${dark ? 'text-white/20' : 'text-line'}`} />
      <div className={`absolute inset-y-0 left-0 overflow-hidden transition-[width] duration-300 ${dark ? 'text-lane' : 'text-blue'}`} style={{ width: `${v}%` }}><div className="lanes h-full" /></div>
    </div>
  )
}

export function Bar({ value, tone = 'blue' }: { value: number; tone?: 'blue' | 'red' | 'green' }) {
  const color = tone === 'red' ? 'bg-red' : tone === 'green' ? 'bg-green' : 'bg-blue'
  return (
    <div className="h-2 rounded-full bg-sunk overflow-hidden">
      <div className={`h-full rounded-full transition-[width] duration-300 ${color}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  )
}

export function Pick<T extends string | number | boolean>({ label, options, value, onChange }: {
  label: string; options: { v: T; label: string; sub?: string }[]; value: T; onChange: (v: T) => void
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-xs font-bold text-sub mb-2 tracking-wide">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(o => (
          <button key={String(o.v)} type="button" className="pick" aria-pressed={o.v === value} onClick={() => onChange(o.v)}>
            {o.label}{o.sub && <span className="text-xs opacity-75 tabular-nums">{o.sub}</span>}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

export function Stepper({ value, onChange, label, max = 20 }: { value: number; onChange: (n: number) => void; label: string; max?: number }) {
  return (
    <div className="inline-flex items-center rounded-xl bg-sunk border border-line p-0.5 shrink-0" role="group" aria-label={`${label} 횟수`}>
      <button type="button" className="btn-icon size-9 rounded-lg" disabled={value <= 0} onClick={() => onChange(value - 1)} aria-label={`${label} 하나 빼기`}><Minus size={16} /></button>
      <output className={`w-7 text-center font-extrabold tabular-nums text-sm ${value ? 'text-red' : 'text-sub'}`}>{value}</output>
      <button type="button" className="btn-icon size-9 rounded-lg" disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`${label} 하나 더하기`}><Plus size={16} /></button>
    </div>
  )
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog ref={ref} onClose={onClose} onClick={e => { if (e.target === ref.current) onClose() }} aria-label={title}
      className={`bg-card text-ink border border-line rounded-2xl p-0 w-[calc(100%-2rem)] ${wide ? 'max-w-4xl' : 'max-w-md'} max-h-[85dvh] shadow-2xl`}>
      {open && (
        <div className="p-5">
          <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-line">
            <h2 className="h2">{title}</h2>
            <button className="btn-icon -mr-2 size-9" onClick={onClose} aria-label="닫기"><X size={20} /></button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  )
}

export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="card py-12 px-6 text-center flex flex-col items-center">
    <span className="size-12 rounded-2xl bg-sunk text-sub grid place-items-center mb-3" aria-hidden="true">
      <Inbox size={22} />
    </span>
    <p className="font-bold text-base">{title}</p>
    {children && <div className="text-sub text-sm mt-1.5 max-w-sm">{children}</div>}
  </div>
)
