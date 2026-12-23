import { useState, type MouseEvent, type PointerEvent } from 'react'
import { ArrowBigLeft, ArrowBigRight, TriangleAlert, Settings2 } from 'lucide-react'
import { selectors } from '../core/vehicle'

export function Cockpit({ manual, action }: { manual: boolean; action: (code: string) => void }) {
  const [menu, open] = useState('')
  // 두 번째 손가락은 브라우저가 click을 생략할 수 있다.
  function activate(run: () => void) {
    return {
      onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
        if (e.button !== 0) return
        e.preventDefault()
        run()
      },
      onClick: (e: MouseEvent<HTMLButtonElement>) => {
        if (!e.detail) run()
      },
    }
  }
  function toggle(name: string) {
    open(menu === name ? '' : name)
  }
  return (
    <>
      <div className="dash">
        <div className="readings">
          <strong data-field="gear" />
          <b data-field="speed" /> km/h <span data-field="rpm" />
        </div>
        <div className="tach">
          <i data-field="tach" />
        </div>
        <div data-field="status" />
        <div className="details">
          <span data-field="grade" />　<span data-field="steer" />　<span data-field="checks" />
        </div>
      </div>
      <div className="wheel" data-input="wheel" aria-label="핸들">
        <svg viewBox="0 0 200 200" data-field="wheel">
          <circle cx="100" cy="100" r="80" fill="none" stroke="#0a1019" strokeWidth="23" />
          <circle cx="100" cy="100" r="81" fill="none" stroke="#374151" strokeWidth="13" />
          <path
            d="M20 90 L180 90 L180 104 L124 120 L110 180 H90 L76 120 L20 104Z"
            fill="#526274"
            stroke="#101823"
            strokeWidth="5"
          />
          <circle cx="100" cy="102" r="33" fill="#1a2535" stroke="#8293a6" strokeWidth="3" />
          <path d="M89 103H111 M96 96H104" stroke="#adc3d6" strokeWidth="4" />
          <path d="M100 9 V31" stroke="#ffbc45" strokeWidth="8" />
          {[0, 1].map((i) => (
            <g key={i} transform={i ? 'translate(200 0) scale(-1 1)' : ''}>
              <rect x="3" y="67" width="31" height="45" rx="14" fill="#da9572" />
              <rect x="6" y="65" width="28" height="36" rx="13" fill="#f4ba92" />
              <rect x="22" y="78" width="16" height="28" rx="8" fill="#ffcca4" />
            </g>
          ))}
        </svg>
      </div>
      {(
        [
          ['clutch', '클러치'],
          ['brake', '제동'],
          ['throttle', '가속'],
        ] as const
      )
        .slice(manual ? 0 : 1)
        .map(([key, name]) => (
          <div key={key} className={'pedal ' + key} data-input={key}>
            <i />
            <b>{name}</b>
            <span />
          </div>
        ))}
      <div className="switches">
        <button aria-label="왼쪽 방향지시등" data-field="left" {...activate(() => action('KeyQ'))}>
          <ArrowBigLeft />
        </button>
        <button aria-label="비상등" data-field="hazard" {...activate(() => action('KeyH'))}>
          <TriangleAlert />
        </button>
        <button aria-label="오른쪽 방향지시등" data-field="right" {...activate(() => action('KeyE'))}>
          <ArrowBigRight />
        </button>
        <button {...activate(() => toggle('device'))} aria-expanded={menu === 'device'}>
          <Settings2 size={17} />
          장치
        </button>
        <button {...activate(() => toggle('gear'))} aria-expanded={menu === 'gear'}>
          기어
        </button>
        {menu && (
          <div className={'popup ' + menu}>
            {menu === 'device'
              ? [
                  ['KeyB', '안전띠'],
                  ['KeyI', '시동'],
                  ['KeyP', '주차브레이크'],
                  ['KeyF', '전조등'],
                  ['KeyT', '와이퍼'],
                  ['KeyO', '차문'],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    {...activate(() => {
                      action(id)
                      open('')
                    })}
                  >
                    {label}
                  </button>
                ))
              : (manual ? ['R', 'N', '1', '2', '3', '4', '5'] : [...selectors]).map((g) => (
                  <button
                    key={g}
                    {...activate(() => {
                      action(manual ? (g === 'R' ? 'KeyR' : 'Digit' + (g === 'N' ? 0 : g)) : 'select' + g)
                      open('')
                    })}
                  >
                    {g}
                  </button>
                ))}
          </div>
        )}
      </div>
    </>
  )
}
