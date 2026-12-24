import { Component, type ReactNode } from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'

/** 브라우저마다 다른 "파일을 받지 못했다"는 오류 문구를 알아봐요. */
export const isLoadFailure = (e: unknown) =>
  /dynamically imported module|importing a module script|preload css|failed to fetch|load failed|networkerror/i.test(String((e as Error)?.message ?? e))

export function LoadError({ failedToLoad = true }: { failedToLoad?: boolean }) {
  return (
    <div role="alert" className="mx-auto max-w-md px-4 pt-20">
      <div className="card text-center py-8 px-6 flex flex-col items-center">
        <span className="size-12 rounded-2xl bg-red-soft text-red grid place-items-center mb-3" aria-hidden="true">
          <AlertTriangle size={22} />
        </span>
        <p className="font-extrabold text-lg">{failedToLoad ? '화면을 불러오지 못했어요' : '화면에 문제가 생겼어요'}</p>
        <p className="text-sub text-sm mt-1.5">{failedToLoad ? '인터넷 연결을 확인한 뒤 다시 불러와 주세요.' : '다시 불러와도 같으면 홈에서 다시 들어가 주세요.'} 저장된 기록은 그대로예요.</p>
        <div className="flex justify-center gap-2 mt-5 w-full">
          <button className="btn btn-main flex-1" onClick={() => location.reload()}>다시 불러오기</button>
          <a className="btn flex-1" href="#/">홈으로</a>
        </div>
      </div>
    </div>
  )
}

export const Loading = () => (
  <div className="py-16 flex flex-col items-center justify-center gap-2.5 text-sub" role="status">
    <Loader2 size={24} className="animate-spin text-blue" aria-hidden="true" />
    <span className="text-sm font-medium">불러오는 중…</span>
  </div>
)

/** 화면을 그리다 오류가 나면 앱 전체가 하얗게 되는 대신 안내를 보여 줘요. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  state = { error: null as unknown }
  static getDerivedStateFromError(error: unknown) { return { error: error ?? new Error('unknown') } }
  render() { return this.state.error ? <LoadError failedToLoad={isLoadFailure(this.state.error)} /> : this.props.children }
}
