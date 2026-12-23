import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import App from './App'
import { DataProvider } from './ui/data'
import { ErrorBoundary } from './ui/LoadError'
import { offlineUnavailable } from './lib/offline'

// 새 버전은 홈 화면에 있을 때만 적용해요. 시험이나 기록 입력 중에 새로고침되지 않게요.
const update = registerSW({
  immediate: true,
  onRegisterError: offlineUnavailable,
  onNeedRefresh() {
    const apply = () => { if (['', '#/', '#'].includes(location.hash)) void update(true) }
    addEventListener('hashchange', apply); apply()
  },
})
void navigator.storage?.persist?.() // 저장 공간이 부족해도 기록이 지워지지 않게 요청해요

createRoot(document.getElementById('root')!).render(<StrictMode><ErrorBoundary><DataProvider><App /></DataProvider></ErrorBoundary></StrictMode>)
