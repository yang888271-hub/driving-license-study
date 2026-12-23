import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import type { DrillSession, QType, Subject } from '../lib/types'
import { db, getKv } from '../lib/db'
import { shuffle, SUBJECTS, TYPE_LABEL, TYPES } from '../lib/exam'
import { theoryStats } from '../lib/stats'
import { Page, Pick } from '../ui/kit'
import { useData } from '../ui/data'
import { go, useRoute } from '../ui/router'
import { startDrill } from './Drill'

type Filter = 'all' | 'new' | 'wrong' | 'mark'
const TOPICS = ['음주·약물', '어린이·보호구역', '보행자·횡단보도', '고속도로', '교차로', '자전거·킥보드', '긴급자동차', '면허·벌점', '주차·정차', '앞지르기·차로', '악천후·야간', '사고·응급', '차량관리·친환경']

export default function Practice() {
  const { bank, byId } = useData()
  const { query } = useRoute()
  const [by, setBy] = useState<'subject' | 'type' | 'topic'>('subject')
  const [subject, setSubject] = useState<Subject | 'all'>((query.get('subject') as Subject) ?? 'all')
  const [type, setType] = useState<QType>('text1')
  const [topic, setTopic] = useState(TOPICS[0])
  const [filter, setFilter] = useState<Filter>('all')
  const [count, setCount] = useState(20)
  const [heavy, setHeavy] = useState(false)
  const [order, setOrder] = useState<'random' | 'seq'>('random')
  const attempts = useLiveQuery(() => db.attempts.toArray())
  const marks = useLiveQuery(() => db.bookmarks.toArray())
  const old = useLiveQuery(() => getKv<DrillSession>('drill'))
  const seen = useMemo(() => theoryStats(attempts ?? [], byId).seen, [attempts, byId])
  const base = useMemo(() => bank.filter(q => (heavy || q.group === 'common') && (by === 'subject' ? subject === 'all' || q.subject === subject : by === 'type' ? q.type === type : q.topics.includes(topic))), [bank, heavy, by, subject, type, topic])
  const markSet = useMemo(() => new Set(marks?.map(m => m.id)), [marks])
  const test: Record<Filter, (id: string) => boolean> = {
    all: () => true, new: id => !seen.has(id), wrong: id => { const r = seen.get(id); return !!r && r.right < r.total }, mark: id => markSet.has(id),
  }
  const n = (f: Filter) => base.filter(q => test[f](q.id)).length
  const pool = base.filter(q => test[filter](q.id))
  const title = by === 'subject' ? (subject === 'all' ? '전체 과목' : subject) : by === 'type' ? TYPE_LABEL[type] : topic
  const canResume = old && old.mode === 'practice' && old.idx > 0 && old.idx < old.ids.length
  return (
    <Page title="과목별 연습" back="/theory">
      {canResume && <button className="card w-full text-left flex items-center gap-2" onClick={() => go('/drill')}><span className="flex-1"><b>{old.title}</b><span className="text-sub text-sm block">{old.idx}/{old.ids.length}문항까지 풀었어요</span></span><span className="font-semibold text-blue">이어서 풀기</span></button>}
      <div className="card space-y-5">
        <Pick label="고르는 기준" value={by} onChange={setBy} options={[{ v: 'subject', label: '과목영역' }, { v: 'type', label: '문항 유형' }, { v: 'topic', label: '주제' }]} />
        {by === 'subject' && <Pick label="과목영역" value={subject} onChange={setSubject} options={[{ v: 'all' as const, label: '전체' }, ...SUBJECTS.map(v => ({ v, label: v }))]} />}
        {by === 'type' && <Pick label="문항 유형" value={type} onChange={setType} options={TYPES.map(v => ({ v, label: TYPE_LABEL[v] }))} />}
        {by === 'topic' && <Pick label="주제" value={topic} onChange={setTopic} options={TOPICS.map(v => ({ v, label: v }))} />}
        <Pick label="문항 거르기" value={filter} onChange={setFilter} options={[{ v: 'all', label: '모두', sub: String(n('all')) }, { v: 'new', label: '안 푼 문제만', sub: String(n('new')) }, { v: 'wrong', label: '틀린 적 있는', sub: String(n('wrong')) }, { v: 'mark', label: '북마크', sub: String(n('mark')) }]} />
        <Pick label="문항 수" value={count} onChange={setCount} options={[10, 20, 40, 100, 0].map(v => ({ v, label: v ? `${v}개` : '전부' }))} />
        <Pick label="순서" value={order} onChange={setOrder} options={[{ v: 'random', label: '무작위' }, { v: 'seq', label: '번호 순서대로' }]} />
        <label className="flex items-center gap-3 min-h-11"><input type="checkbox" className="size-5 accent-blue" checked={heavy} onChange={e => setHeavy(e.target.checked)} /><span>대형·특수 전용 문항도 섞기<span className="block text-sm text-sub">1001~1136번, 대형·견인·구난차 면허용 문항이에요.</span></span></label>
        <button className="btn btn-main w-full" disabled={!pool.length} onClick={() => {
          const ids = (order === 'random' ? shuffle(pool) : pool).map(q => q.id)
          void startDrill('practice', title, count ? ids.slice(0, count) : ids)
        }}>{pool.length ? `${count ? Math.min(count, pool.length) : pool.length}문항 풀기` : '조건에 맞는 문항이 없어요'}</button>
      </div>
      <p className="text-sm text-sub">공단 자료에는 과목영역 표시가 없어서, 과목과 주제는 문항에 나온 낱말로 자동 분류했어요.</p>
    </Page>
  )
}
