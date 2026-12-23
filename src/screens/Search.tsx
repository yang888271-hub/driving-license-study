import { useDeferredValue, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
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
      <input className="field" type="search" placeholder="낱말이나 문항 번호 (예: 회전교차로, 681)" aria-label="문항 검색" value={text} onChange={e => { setText(e.target.value); setShow(30) }} />
      <div className="flex items-center justify-between">
        <button className="pick" aria-pressed={only} onClick={() => setOnly(!only)}>북마크만 {marks?.length ?? 0}</button>
        <p className="text-sub tabular-nums" role="status">{list.length.toLocaleString()}문항</p>
      </div>
      {list.length === 0 && <Empty title={only && !marks?.length ? '북마크한 문항이 없어요' : '맞는 문항이 없어요'}>{only && !marks?.length ? '문항 오른쪽 위의 책갈피를 누르면 여기에 모여요.' : '다른 낱말로 찾아 보세요.'}</Empty>}
      <ul className="space-y-2">
        {list.slice(0, show).map(q => (
          <li key={q.id} className="card p-0">
            <button className="w-full text-left p-4 flex gap-2" aria-expanded={open === q.id} onClick={() => setOpen(open === q.id ? undefined : q.id)}><span className="font-bold tabular-nums text-blue">{q.no}</span><span className={open === q.id ? 'text-sub' : ''}>{open === q.id ? '접기' : q.text}</span></button>
            {open === q.id && <div className="px-4 pb-4"><QuestionView q={q} head={`공단 ${q.no}번`} chosen={[]} reveal /></div>}
          </li>
        ))}
      </ul>
      {list.length > show && <button className="btn w-full" onClick={() => setShow(show + 50)}>더 보기</button>}
    </Page>
  )
}
