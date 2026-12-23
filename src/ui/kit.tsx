import { useEffect, useRef, type ReactNode } from 'react'
import { ChevronLeft, Minus, Plus, X } from 'lucide-react'
import { go } from './router'

export function Page({ title, back, actions, children }: { title: string; back?: string; actions?: ReactNode; children: ReactNode }) {
  useEffect(() => { document.title = `${title} · 면허 한 번에` }, [title])
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-8">
      <header className="flex items-center gap-1 min-h-14 pt-1">
        {back && <button className="btn-icon -ml-3" onClick={() => go(back)} aria-label="뒤로"><ChevronLeft /></button>}
        <h1 className="text-xl font-bold flex-1 min-w-0 truncate">{title}</h1>
        {actions}
      </header>
      <div className="space-y-4">{children}</div>
    </div>
  )
}

/** 점수를 도로 표지처럼: 합격은 파란 지시표지, 불합격은 빨간 테두리 제한표지 */
export function ScoreSign({ score, passed, size = 'md', label }: { score: number; passed: boolean; size?: 'sm' | 'md' | 'lg'; label?: string }) {
  const s = { sm: 'size-12 text-base border-[5px]', md: 'size-20 text-2xl border-[8px]', lg: 'size-32 text-5xl border-[12px]' }[size]
  return (
    <div role="img" aria-label={`${score}점 ${label ?? (passed ? '합격' : '불합격')}`}
      className={`${s} shrink-0 rounded-full grid place-items-center font-extrabold tabular-nums tracking-tight ${passed ? 'bg-[#0b57b7] text-white border-[#0b57b7] ring-2 ring-inset ring-white/70' : 'bg-white text-[#17202a] border-[#d3222a]'}`}>
      {score}
    </div>
  )
}

/** 차선 모양 진행 막대 */
export function Lane({ value, label, dark }: { value: number; label: string; dark?: boolean }) {
  const v = Math.max(0, Math.min(100, value))
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}
      className={`relative h-1.5 overflow-hidden ${dark ? '' : 'rounded-sm'}`}>
      <div className={`lanes absolute inset-0 ${dark ? 'text-white/25' : 'text-line'}`} />
      <div className={`absolute inset-y-0 left-0 overflow-hidden ${dark ? 'text-lane' : 'text-blue'}`} style={{ width: `${v}%` }}><div className="lanes h-full" /></div>
    </div>
  )
}

export function Bar({ value, tone = 'blue' }: { value: number; tone?: 'blue' | 'red' }) {
  return <div className="h-2 rounded-sm bg-sunk overflow-hidden"><div className={`h-full rounded-r-sm ${tone === 'red' ? 'bg-red' : 'bg-blue'}`} style={{ width: `${value}%` }} /></div>
}

export function Pick<T extends string | number | boolean>({ label, options, value, onChange }: {
  label: string; options: { v: T; label: string; sub?: string }[]; value: T; onChange: (v: T) => void
}) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-sub mb-1.5">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(o => (
          <button key={String(o.v)} type="button" className="pick" aria-pressed={o.v === value} onClick={() => onChange(o.v)}>
            {o.label}{o.sub && <span className="ml-1.5 text-[0.8125rem] opacity-75 tabular-nums">{o.sub}</span>}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

export function Stepper({ value, onChange, label, max = 20 }: { value: number; onChange: (n: number) => void; label: string; max?: number }) {
  return (
    <div className="flex items-center shrink-0" role="group" aria-label={`${label} 횟수`}>
      <button type="button" className="btn-icon" disabled={value <= 0} onClick={() => onChange(value - 1)} aria-label={`${label} 하나 빼기`}><Minus size={18} /></button>
      <output className={`w-6 text-center font-bold tabular-nums ${value ? 'text-red' : 'text-sub'}`}>{value}</output>
      <button type="button" className="btn-icon" disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`${label} 하나 더하기`}><Plus size={18} /></button>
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
      className={`bg-card text-ink rounded-2xl p-0 w-[calc(100%-2rem)] ${wide ? 'max-w-4xl' : 'max-w-md'} max-h-[85dvh]`}>
      {open && (
        <div className="p-4">
          <div className="flex items-center justify-between mb-2"><h2 className="h2">{title}</h2>
            <button className="btn-icon -mr-2" onClick={onClose} aria-label="닫기"><X size={20} /></button></div>
          {children}
        </div>
      )}
    </dialog>
  )
}

export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="card py-10 text-center"><p className="font-bold">{title}</p>{children && <div className="text-sub mt-1">{children}</div>}</div>
)
