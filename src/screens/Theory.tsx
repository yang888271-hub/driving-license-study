import { useLiveQuery } from 'dexie-react-hooks'
import { BarChart3, ChevronRight, ListChecks, NotebookPen, Search, Timer } from 'lucide-react'
import type { ReactNode } from 'react'
import type { MockSession } from '../lib/types'
import { db, getKv } from '../lib/db'
import { isDue } from '../lib/leitner'
import { LICENSE } from '../lib/exam'
import { Page } from '../ui/kit'
import { useData } from '../ui/data'
import { go } from '../ui/router'

export const MenuRow = ({ icon, title, desc, to, badge }: { icon: ReactNode; title: string; desc: string; to: string; badge?: string }) => (
  <a href={`#${to}`} className="flex items-center gap-3 py-3.5 px-4">
    <span className="text-blue shrink-0">{icon}</span>
    <span className="flex-1 min-w-0"><span className="font-bold block">{title}</span><span className="text-sub text-sm block">{desc}</span></span>
    {badge && <span className="chip bg-red-soft text-red font-bold">{badge}</span>}
    <ChevronRight size={18} className="text-sub shrink-0" />
  </a>
)

export default function Theory() {
  const { settings, today, bank } = useData()
  const cards = useLiveQuery(() => db.cards.toArray()) ?? []
  const session = useLiveQuery(() => getKv<MockSession>('mock'))
  const due = cards.filter(c => isDue(c, today)).length
  const lic = LICENSE[settings.licenseType]
  return (
    <Page title="학과시험">
      <section className="card">
        <p className="text-sub text-sm">{lic.label} · 합격선 {lic.pass}점</p>
        <h2 className="h2 mt-0.5">{session ? '풀던 모의고사가 있어요' : '실제 시험처럼 풀어 보기'}</h2>
        <button className="btn btn-main w-full mt-3" onClick={() => go(session ? '/theory/exam' : '/theory/mock')}>
          <Timer size={18} />{session ? `${session.idx + 1}번부터 이어서 풀기` : '모의고사 시작하기'}
        </button>
      </section>
      <nav className="card p-0 divide-y divide-line" aria-label="학과 메뉴">
        <MenuRow icon={<ListChecks />} to="/theory/practice" title="과목별 연습" desc="한 문항씩 바로 채점하고 해설 보기" />
        <MenuRow icon={<NotebookPen />} to="/review" title="오답노트" desc={cards.length ? `모두 ${cards.length}개, 오늘 복습 ${due}개` : '틀린 문항이 자동으로 담겨요'} badge={due ? String(due) : undefined} />
        <MenuRow icon={<BarChart3 />} to="/theory/stats" title="학과 통계" desc="과목별 정답률, 점수 추이, 자주 틀린 문항" />
        <MenuRow icon={<Search />} to="/theory/search" title="문항 찾기·북마크" desc={`${bank.length.toLocaleString()}문항에서 검색`} />
      </nav>
    </Page>
  )
}
