import { examCar } from '../core/examCar'
import { useState } from 'react'
import { allowTilt } from '../input/tilt'
import { LICENSE } from '../../lib/exam'
import type { License } from '../../lib/types'

export function defaults() {
  const initial = {
    seat: 0,
    left: 19,
    right: 19,
    fov: matchMedia('(pointer: coarse)').matches ? 50 : 55,
    tilt: false,
    fast: false,
    mouse: false,
    reduce: false,
  }
  try {
    const saved = JSON.parse(localStorage.getItem('sim.prefs') || '{}')
    return {
      ...initial,
      ...saved,
      seat: Number.isFinite(saved?.seat) ? Math.max(-2, Math.min(3, saved.seat)) : 0,
      tilt: false,
    } as typeof initial
  } catch {
    return initial
  }
}
export type Preferences = ReturnType<typeof defaults>
export async function fullscreen() {
  try {
    if (!document.fullscreenElement && document.fullscreenEnabled) await document.documentElement.requestFullscreen()
    const orientation = screen.orientation as ScreenOrientation & { lock?: (mode: string) => Promise<void> }
    await orientation?.lock?.('landscape')
  } catch {
    /* 방향 잠금을 지원하지 않으면 화면 회전 버튼을 사용한다. */
  }
}

export function Options({
  prefs,
  change,
  license,
  choose,
  reset,
  resume,
  exit,
}: {
  prefs: Preferences
  change: (opts: Preferences) => void
  license: License
  choose: (id: License) => void
  reset: (x: number, tutorial?: boolean) => void
  resume: () => void
  exit?: () => void
}) {
  const views = [
    ['seat', '운전석 높이', -2, 3, 'cm'],
    ['fov', '시야각', 45, 70, '°'],
    ['left', '왼쪽 거울', 5, 38, '°'],
    ['right', '오른쪽 거울', 5, 38, '°'],
  ] as const
  const [preview, select] = useState<number | null>(null)
  const [blocked, deny] = useState(false)
  async function toggleTilt() {
    if (!prefs.tilt && !(await allowTilt())) {
      deny(true)
      return
    }
    deny(false)
    change({ ...prefs, tilt: !prefs.tilt })
  }
  if (preview !== null) {
    const [key, label, min, max, unit] = views[preview]
    return (
      <article className="fitSeat">
        <section aria-label="운전석 맞춤">
          <div>
            {views.map(([id, name], i) => (
              <button key={id} aria-pressed={i === preview} onClick={() => select(i)}>
                {name}
              </button>
            ))}
          </div>
          <label>
            <input
              type="range"
              aria-label={label}
              value={prefs[key]}
              min={min}
              max={max}
              onChange={(e) => change({ ...prefs, [key]: Number(e.target.value) })}
            />
            <output>
              {prefs[key]}
              {unit}
            </output>
          </label>
          <div>
            <button
              onClick={() =>
                change({
                  ...prefs,
                  seat: 0,
                  fov: matchMedia('(pointer: coarse)').matches ? 50 : 55,
                  left: 19,
                  right: 19,
                })
              }
            >
              시야 초기화
            </button>
            <button onClick={() => select(null)}>설정으로</button>
            <button onClick={resume}>계속하기</button>
          </div>
        </section>
      </article>
    )
  }
  return (
    <article className="options">
      <section>
        <div>
          <b>일시정지</b>
          <button onClick={resume}>{exit ? '계속하기' : '계속하기 · Esc'}</button>
          {exit && <button onClick={exit}>나가기</button>}
        </div>
        {!exit && (
          <div>
            <select aria-label="연습 차량" value={license} onChange={(e) => choose(e.target.value as License)}>
              {Object.entries(LICENSE).map(([id, item]) => (
                <option key={id} value={id}>
                  {item.label} · {examCar(id as License).name}
                </option>
              ))}
            </select>
            <button onClick={() => reset(0)}>평지 출발</button>
            <button onClick={() => reset(36)}>경사 출발</button>
            <button onClick={() => reset(0, true)}>조작 익히기</button>
          </div>
        )}
        <button className="fitOpen" onClick={() => select(0)}>
          <span>운전석 맞춤</span>
          <small>
            높이 {prefs.seat} cm　시야각 {prefs.fov}°　좌우 거울 {prefs.left}° / {prefs.right}°
          </small>
          <span aria-hidden="true">›</span>
        </button>
        <div>
          {(
            [
              ['fast', '빠른 핸들'],
              ['mouse', '마우스로 핸들'],
              ['reduce', '멀미 줄이기'],
            ] as const
          ).map(([key, label]) => (
            <button key={key} aria-pressed={prefs[key]} onClick={() => change({ ...prefs, [key]: !prefs[key] })}>
              {label} {prefs[key] ? '켬' : '끔'}
            </button>
          ))}
        </div>
        <div>
          <button aria-pressed={prefs.tilt} onClick={toggleTilt}>
            기울이기 {prefs.tilt ? '켬' : '끔'}
          </button>
          <small>{blocked ? '이 기기에서 센서를 사용할 수 없어요.' : '휴대폰을 수평으로 잡고 켜세요.'}</small>
        </div>
        <dl className="shortcuts">
          <div><dt><kbd>B</kbd> <kbd>I</kbd> <kbd>P</kbd></dt><dd>안전띠 · 시동 · 주차브레이크</dd></div>
          <div><dt><kbd>A</kbd> <kbd>D</kbd> / <kbd>W</kbd> <kbd>S</kbd> <kbd>Z</kbd></dt><dd>조향 · 가속 · 부드러운/급제동</dd></div>
          <div>
            <dt>{LICENSE[license].manual ? <><kbd>Space</kbd> <kbd>C</kbd> <kbd>1</kbd>~<kbd>5</kbd> <kbd>R</kbd></> : <><kbd>[</kbd> <kbd>]</kbd></>}</dt>
            <dd>{LICENSE[license].manual ? '클러치 · 고정 · 변속 · 후진(0 중립)' : '기어 이동 (P · R · N · D)'}</dd>
          </div>
          <div><dt><kbd>Q</kbd> <kbd>E</kbd> <kbd>H</kbd> <kbd>F</kbd> <kbd>T</kbd> <kbd>G</kbd></dt><dd>깜빡이 · 비상등 · 전조등 · 와이퍼 · 경적</dd></div>
          <div><dt><kbd>←</kbd> <kbd>↓</kbd> <kbd>→</kbd> · <kbd>Shift</kbd>+방향</dt><dd>거울 보기 · 고개 돌려 사각 확인</dd></div>
          <div><dt>거울 터치</dt><dd>짧게 누르면 확대, 길게 누르면 확인</dd></div>
        </dl>
        <div>
          {!exit && <a href="#/skill">기능시험으로</a>}
          <button onClick={() => (document.fullscreenElement ? void document.exitFullscreen() : void fullscreen())}>
            전체 화면 전환
          </button>
        </div>
        <small>감각은 실제 차와 달라요. 운전 중에는 쓰지 마세요.</small>
      </section>
    </article>
  )
}
