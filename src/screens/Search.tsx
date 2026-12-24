import { useDeferredValue, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Bookmark, ChevronDown, Search, X } from 'lucide-react'
import { db } from '../lib/db'
import { Empty, Page } from '../ui/kit'
import { useData } from '../ui/data'
import { QuestionView } from '../ui/QuestionView'

export default function SearchPage() {
  const { bank } = useData()
  const [text, setText] = useState('')
  const [only, setOnly] = useState(false)
  const [show, setShow] = useState(30)
  const [open, setOpen] = useState<string>()
  const term = useDeferredValue(text.trim())
  const marks = useLiveQuery(() => db.bookmarks.toArray())
  const list = useMemo(() => {
    const ids = new Set(marks?.map(m => m.id)), words = term.split(/\s+/).filter(Boolean)
    return bank.filter(q => (!only || ids.has(q.id)) && (/^\d+$/.test(term) ? q.no === Number(term) || q.text.includes(term) : words.every(w => q.text.includes(w) || q.choices.some(c => c.includes(w)) || q.explanation?.includes(w))))
  }, [bank, term, only, marks])
  return (
    <Page title="문항 찾기" back="/theory">
      <div className="relative">
        <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sub" aria-hidden="true" />
        <input
          className="field pl-10 pr-10"
          type="search"
          placeholder="낱말이나 문항 번호 (예: 회전교차로, 681)"
          aria-label="문항 검색"
          value={text}
          onChange={e => { setText(e.target.value); setShow(30) }}
        />
        {text && (
          <button type="button" className="btn-icon size-9 absolute right-1 top-1/2 -translate-y-1/2" aria-label="검색어 지우기" onClick={() => { setText(''); setShow(30) }}>
            <X size={16} />
          </button>
        )}
      </div>
      <div className="flex items-center justify-between gap-2">
        <button className="pick" aria-pressed={only} onClick={() => setOnly(!only)}>
          <Bookmark size={15} fill={only ? 'currentColor' : 'none'} />북마크만 <span className="tabular-nums opacity-80">{marks?.length ?? 0}</span>
        </button>
        <p className="text-sm font-semibold text-sub tabular-nums" role="status">{list.length.toLocaleString()}문항</p>
      </div>
      {list.length === 0 && <Empty title={only && !marks?.length ? '북마크한 문항이 없어요' : '맞는 문항이 없어요'}>{only && !marks?.length ? '문항 오른쪽 위의 책갈피를 누르면 여기에 모여요.' : '다른 낱말로 찾아 보세요.'}</Empty>}
      <ul className="space-y-2">
        {list.slice(0, show).map(q => {
          const isOpen = open === q.id
          return (
            <li key={q.id} className="card p-0 overflow-hidden">
              <button className="w-full text-left p-4 flex items-start gap-2.5 hover:bg-sunk/60 transition-colors" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? undefined : q.id)}>
                <span className="chip bg-blue-soft text-blue font-extrabold tabular-nums shrink-0 mt-0.5">{q.no}</span>
                <span className={`flex-1 leading-snug ${isOpen ? 'text-sub font-medium' : 'font-medium'}`}>{isOpen ? '문항 접기' : q.text}</span>
                <ChevronDown size={18} className={`text-sub shrink-0 mt-0.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
              </button>
              {isOpen && <div className="px-4 pb-4 pt-1 border-t border-line/60"><QuestionView q={q} head={`공단 ${q.no}번`} chosen={[]} reveal /></div>}
            </li>
          )
        })}
      </ul>
      {list.length > show && <button className="btn w-full" onClick={() => setShow(show + 50)}>50문항 더 보기</button>}
    </Page>
  )
}
