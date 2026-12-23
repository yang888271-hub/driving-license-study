import { useState } from 'react'
import { Bookmark, Check, ExternalLink, X, ZoomIn } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import type { Img, Question } from '../lib/types'
import { TYPE_LABEL } from '../lib/exam'
import { db } from '../lib/db'
import { Modal } from './kit'

export const VIDEO_URL = 'https://www.safedriving.or.kr/subExamBoard/selectSubExamBoardMovieList.do?menuCd=MN-PO-1153'

/** 답이 하나면 바로 바꾸고, 여러 개면 정해진 개수까지만 골라요(넘치면 먼저 고른 것을 뺌). */
export const toggleChoice = (q: Question, chosen: number[], n: number) => {
  if (q.answer.length === 1) return [n]
  if (chosen.includes(n)) return chosen.filter(x => x !== n)
  return [...chosen, n].slice(-q.answer.length)
}

export function BookmarkButton({ id }: { id: string }) {
  const on = useLiveQuery(() => db.bookmarks.get(id), [id])
  return (
    <button className={`btn-icon ${on ? 'text-blue' : ''}`} aria-pressed={!!on} aria-label="북마크"
      onClick={() => (on ? db.bookmarks.delete(id) : db.bookmarks.put({ id, at: Date.now() }))}>
      <Bookmark size={20} fill={on ? 'currentColor' : 'none'} />
    </button>
  )
}

function Picture({ img, alt, sign }: { img: Img; alt: string; sign?: boolean }) {
  const [zoom, setZoom] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setZoom(true)} aria-label="그림 크게 보기"
        className="relative block w-full rounded-lg border border-line bg-white overflow-hidden">
        <img src={`./${img.src}`} width={img.w} height={img.h} alt={alt} className={`mx-auto h-auto ${sign ? 'max-h-52 w-auto p-3' : 'w-full'}`} />
        <span className="absolute right-2 bottom-2 rounded-md bg-black/60 text-white p-1.5"><ZoomIn size={16} /></span>
      </button>
      <Modal open={zoom} onClose={() => setZoom(false)} title="그림" wide>
        <img src={`./${img.src}`} alt={alt} className="w-full max-h-[70dvh] object-contain bg-white rounded-lg" />
      </Modal>
    </>
  )
}

export function QuestionView({ q, head, chosen, onChoose, reveal }: {
  q: Question; head: string; chosen: number[]; onChoose?: (n: number) => void; reveal: boolean
}) {
  const multi = q.answer.length > 1
  return (
    <article>
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="font-bold tabular-nums mr-1">{head}</span>
        <span className="chip">{TYPE_LABEL[q.type]}</span>
        {multi && <span className="chip bg-amber-soft text-amber">{q.answer.length}개 고르기</span>}
        {q.group === 'heavy' && <span className="chip">대형·특수</span>}
        <span className="ml-auto -mr-2"><BookmarkButton id={q.id} /></span>
      </div>
      <h2 className="text-[1.125rem] leading-relaxed font-semibold mb-3">{q.text}</h2>
      {q.type === 'video' && (
        <p className="rounded-lg bg-amber-soft text-amber p-3 mb-3 text-sm">
          영상이 있어야 풀 수 있는 문항이에요. 영상은 공단 누리집에서 <b>{q.no}번</b>을 찾아 보세요(인터넷 필요).
          <a className="flex items-center gap-1 font-semibold underline mt-1" href={VIDEO_URL} target="_blank" rel="noreferrer">공단 동영상 문제 열기 <ExternalLink size={14} /></a>
        </p>
      )}
      {q.image && <div className="mb-3"><Picture img={q.image} sign={q.type === 'sign'} alt={reveal ? `${q.no}번 문항 그림` : '문항 그림'} /></div>}
      {q.conditions.length > 0 && (
        <ul className="mb-3 rounded-lg bg-sunk px-3 py-2 text-[0.9375rem]" aria-label="상황 조건">
          {q.conditions.map(c => <li key={c} className="flex gap-2"><span aria-hidden className="mt-[0.6em] size-1.5 bg-blue shrink-0" />{c}</li>)}
        </ul>
      )}
      <ol className="space-y-2">
        {q.choices.map((c, i) => {
          const n = i + 1, on = chosen.includes(n), right = q.answer.includes(n)
          const tone = reveal
            ? right ? 'border-green bg-green-soft' : on ? 'border-red bg-red-soft' : 'border-line bg-card'
            : on ? 'border-blue bg-blue-soft' : 'border-line bg-card'
          return (
            <li key={n}>
              <button type="button" disabled={reveal || !onChoose} aria-pressed={on} onClick={() => onChoose?.(n)}
                className={`w-full text-left flex gap-3 rounded-lg border-2 px-3 py-3 min-h-12 ${tone}`}>
                <span className={`size-6 shrink-0 grid place-items-center text-sm font-bold tabular-nums border-2 ${multi ? 'rounded-md' : 'rounded-full'} ${on ? (reveal ? (right ? 'bg-green border-green text-card' : 'bg-red border-red text-card') : 'bg-blue border-blue text-on-blue') : reveal && right ? 'border-green text-green' : 'border-line text-sub'}`}>
                  {reveal && right ? <Check size={15} strokeWidth={3} /> : reveal && on ? <X size={15} strokeWidth={3} /> : n}
                </span>
                <span className="flex-1">{c}
                  {reveal && (right || on) && <span className={`block text-[0.8125rem] font-semibold ${right ? 'text-green' : 'text-red'}`}>{right ? (on ? '정답 · 내가 고름' : '정답') : '내가 고름'}</span>}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
      {reveal && (q.explanation || q.explanationImage) && (
        <section className="mt-4 border-l-4 border-blue pl-3">
          <h3 className="font-bold text-sm text-blue">해설</h3>
          {q.explanation && <p className="whitespace-pre-line text-[0.9375rem] mt-1">{q.explanation}</p>}
          {q.explanationImage && <div className="mt-2 max-w-md"><Picture img={q.explanationImage} alt="해설 그림" /></div>}
        </section>
      )}
    </article>
  )
}
