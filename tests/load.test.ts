import { expect, it } from 'vitest'
import { ErrorBoundary, isLoadFailure } from '../src/ui/LoadError'

it.each([
  'Failed to fetch dynamically imported module: https://example.test/assets/a.js', // Chrome
  'Importing a module script failed.', // Safari
  'error loading dynamically imported module: https://example.test/assets/a.js', // Firefox
  'Unable to preload CSS for /assets/a.css', // Vite
])('파일을 못 받은 오류로 알아본다: %s', m => expect(isLoadFailure(new Error(m))).toBe(true))
it('앱 자체 오류는 인터넷 탓으로 안내하지 않는다', () => {
  expect(isLoadFailure(new TypeError("Cannot read properties of null (reading 'x')"))).toBe(false)
  expect(ErrorBoundary.getDerivedStateFromError(undefined).error).toBeTruthy()
})
