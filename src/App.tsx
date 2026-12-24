import { lazy, Suspense, useEffect } from 'react'
import { BookOpen, Car, House, Route, Settings2 } from 'lucide-react'
import { useRoute } from './ui/router'
import { Empty, Page } from './ui/kit'
import { ErrorBoundary, Loading } from './ui/LoadError'
import Home from './screens/Home'
import Theory from './screens/Theory'
import { Exam, MockSetup } from './screens/Mock'
import Result from './screens/Result'
import Practice from './screens/Practice'
import Drill from './screens/Drill'
import Review from './screens/Review'
import SearchPage from './screens/Search'
import Skill, { CourseCards } from './screens/Skill'
import Road, { RoadCards } from './screens/Road'
import { LogForm, LogList } from './screens/Logs'
import Settings from './screens/Settings'
const Simulation = lazy(() => import('./sim/ui/Simulation'))
const DevDrive = lazy(() => import('./sim/ui/DevDrive'))
const Stats = lazy(() => import('./screens/Stats'))

const TABS = [
  { to: '/', key: '', label: '홈', icon: House },
  { to: '/theory', key: 'theory', label: '학과', icon: BookOpen },
  { to: '/skill', key: 'skill', label: '기능', icon: Route },
  { to: '/road', key: 'road', label: '도로주행', icon: Car },
  { to: '/settings', key: 'settings', label: '설정', icon: Settings2 },
]

function Screen({ path, parts }: { path: string; parts: string[] }) {
  const id = parts[2] ? Number(parts[2]) : undefined
  if (parts[0] === 'sim' && parts[1] !== 'dev') return <Suspense fallback={<Loading />}><Simulation key={path} /></Suspense>
  switch (`/${parts.slice(0, 2).join('/')}`) {
    case '/': return <Home />
    case '/theory': return <Theory />
    case '/theory/mock': return <MockSetup />
    case '/theory/exam': return <Exam />
    case '/theory/result': return <Result id={id!} key={id} />
    case '/theory/practice': return <Practice key={path} />
    case '/theory/stats': return <Suspense fallback={<Loading />}><Stats /></Suspense>
    case '/theory/search': return <SearchPage />
    case '/drill': return <Drill />
    case '/review': return <Review />
    case '/sim/dev': return <Suspense fallback={<Loading />}><DevDrive /></Suspense>
    case '/skill': return <Skill />
    case '/skill/course': return <CourseCards />
    case '/skill/log': return <LogForm test="skill" id={id} key={path} />
    case '/skill/logs': return <LogList test="skill" />
    case '/road': return <Road />
    case '/road/cards': return <RoadCards />
    case '/road/log': return <LogForm test="road" id={id} key={path} />
    case '/road/logs': return <LogList test="road" />
    case '/settings': return <Settings />
    default: return <Page title="없는 화면" back="/"><Empty title="이 주소에는 화면이 없어요" /></Page>
  }
}

export default function App() {
  const { path, parts } = useRoute()
  useEffect(() => { scrollTo(0, 0); if (path === '/') document.title = '면허 한 번에' }, [path])
  const exam = parts[0] === 'sim' || path === '/theory/exam' // 시험 중에는 탭을 숨겨서 실수로 나가지 않게 해요
  const key = ['drill', 'review'].includes(parts[0]) ? 'theory' : parts[0] ?? ''
  return (
    <div className={exam ? '' : 'md:pl-24'}>
      <main className={exam ? '' : 'pb-[calc(4.75rem+env(safe-area-inset-bottom))] md:pb-4'}>
        <ErrorBoundary key={path}><Screen path={path} parts={parts} /></ErrorBoundary>
      </main>
      {!exam && (
        <nav
          aria-label="주 메뉴"
          className="fixed z-20 bg-card/92 backdrop-blur-md border-line inset-x-0 bottom-0 border-t pb-[env(safe-area-inset-bottom)] md:inset-y-0 md:right-auto md:w-24 md:border-t-0 md:border-r"
        >
          <div className="hidden md:flex flex-col items-center pt-5 pb-4 border-b border-line mx-3 mb-2">
            <span className="size-10 rounded-xl bg-blue text-on-blue grid place-items-center shadow-sm" aria-hidden="true">
              <Car size={20} />
            </span>
            <span className="text-[11px] font-extrabold mt-1.5 tracking-tight text-ink">면허 한 번에</span>
          </div>
          <ul className="grid grid-cols-5 px-1.5 py-1 md:grid-cols-1 md:px-2.5 md:pt-1 md:gap-1.5">
            {TABS.map(t => {
              const on = t.key === key
              return (
                <li key={t.to}>
                  <a
                    href={`#${t.to}`}
                    aria-current={on ? 'page' : undefined}
                    className={`relative flex flex-col items-center justify-center gap-0.5 h-14 md:h-15 rounded-xl text-[11px] font-bold transition duration-150 ${on ? 'text-blue bg-blue-soft/85' : 'text-sub hover:bg-sunk/80 hover:text-ink'}`}
                  >
                    <t.icon size={21} strokeWidth={on ? 2.4 : 1.9} />
                    <span>{t.label}</span>
                  </a>
                </li>
              )
            })}
          </ul>
        </nav>
      )}
    </div>
  )
}
