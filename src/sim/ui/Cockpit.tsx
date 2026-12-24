import { useEffect, useState, type MouseEvent, type PointerEvent } from 'react'
import {
  ArrowBigLeft,
  ArrowBigRight,
  BatteryWarning,
  Power,
  CircleAlert,
  CircleParking,
  DoorOpen,
  Fuel,
  Lightbulb,
  Settings2,
  Snowflake,
  Sun,
  Thermometer,
  TriangleAlert,
  UserRoundX,
  Wind,
  Wrench,
} from 'lucide-react'
import { selectors } from '../core/vehicle'

const LAMPS = [
  ['belt', '안전띠', UserRoundX],
  ['park', '주차브레이크', CircleParking],
  ['battery', '충전', BatteryWarning],
  ['engine', '엔진', Wrench],
  ['door', '문 열림', DoorOpen],
  ['low', '하향등', Lightbulb],
  ['high', '상향등', Sun],
  ['wiper', '와이퍼', Wind],
  ['fuel', '연료 부족', Fuel],
  ['heat', '엔진 온도', Thermometer],
  ['tire', '타이어 공기압', CircleAlert],
  ['ice', '노면 결빙 주의', Snowflake],
] as const
/** 바늘 계기. 왼쪽 아래(-120°)에서 오른쪽 아래(120°)까지 돈다. */
function Dial({ max, step, red, unit, name, small }: { max: number; step: number; red?: number; unit: string; name: string; small: [string, string, string] }) {
  const at = (v: number, r: number) => {
    const t = ((-120 + (240 * v) / max) * Math.PI) / 180
    return [60 + r * Math.sin(t), 60 - r * Math.cos(t)]
  }
  const marks = Array.from({ length: (max / step) * 2 + 1 }, (_, i) => (i * step) / 2)
  return (
    <svg className={'dial ' + name} viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <radialGradient id={'face-' + name} cx="50%" cy="38%" r="65%">
          <stop offset="0%" stopColor="#161d26" />
          <stop offset="72%" stopColor="#0a0e13" />
          <stop offset="100%" stopColor="#05070a" />
        </radialGradient>
        <linearGradient id={'bezel-' + name} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#9aa4ae" />
          <stop offset="45%" stopColor="#454d56" />
          <stop offset="100%" stopColor="#1d2228" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="60" r="57.5" fill={`url(#face-${name})`} stroke={`url(#bezel-${name})`} strokeWidth="2.4" />
      <circle cx="60" cy="60" r="53" fill="none" stroke="#1b232d" strokeWidth="4.5" />
      {marks.map((v, i) => {
        const [x, y] = at(v, 52),
          [p, q] = at(v, i % 2 ? 47.5 : 43.5),
          [m, n] = at(v, 33.5)
        const color = red !== undefined && v >= red ? '#ff5b4d' : i % 2 ? '#8f9ca8' : '#eef3f8'
        return (
          <g key={v}>
            <path d={`M${x} ${y}L${p} ${q}`} stroke={color} strokeWidth={i % 2 ? 1.1 : 2.1} strokeLinecap="round" />
            {i % 2 === 0 && (
              <text x={m} y={n + 3.6} fill={color} fontSize="10.5" fontWeight="700" textAnchor="middle">
                {v}
              </text>
            )}
          </g>
        )
      })}
      <text x="60" y="81" fill="#9fb0bf" fontSize="8.5" letterSpacing=".4" textAnchor="middle">
        {unit}
      </text>
      {/* 연료(E~F)와 냉각수 온도(C~H) */}
      <path d="M44 98 H76" stroke="#4c5762" strokeWidth="2.6" strokeLinecap="round" />
      <path d={small[0] === 'fuel' ? 'M44 98 H49' : 'M71 98 H76'} stroke="#ff5b4d" strokeWidth="2.6" strokeLinecap="round" />
      <path data-field={small[0]} d="M44 93 V103" stroke="#f5f9fc" strokeWidth="2.6" strokeLinecap="round" />
      {[38, 82].map((x, i) => (
        <text key={x} x={x} y="101.5" fill="#d7e1ea" fontSize="8.8" textAnchor="middle">
          {small[i + 1]}
        </text>
      ))}
      <g data-field={name} className="needle">
        <path d="M58.4 69 L59.4 12 H60.6 L61.6 69Z" fill="#ff683b" />
        <path d="M59.6 66 L59.8 15 H60.2 L60.4 66Z" fill="#ffd2bf" opacity=".75" />
      </g>
      <circle cx="60" cy="60" r="7.2" fill="#232930" stroke="#707983" strokeWidth="1.2" />
      <circle cx="60" cy="60" r="2.6" fill="#505862" />
    </svg>
  )
}
function ArcGauge({ rpm }: { rpm: boolean }) {
  const color = rpm ? '#63d6ff' : '#5ff4d3'
  const arc = 'M23 86 A46 46 0 1 1 97 86'
  return (
    <svg className="dial arcGauge" viewBox="0 0 120 120" aria-hidden="true">
      <path d={arc} stroke="#233847" strokeWidth="9" fill="none" />
      <path d={arc} stroke={color} strokeWidth="6" fill="none" pathLength="100"
        strokeDasharray="100" strokeDashoffset="100" data-field={rpm ? 'rpmNeedle' : 'speedNeedle'} />
      <path d={arc} stroke="#8db2c4" strokeWidth="2" fill="none" pathLength="100" strokeDasharray=".7 3.3"/>
      <path d="M31 80 A36 36 0 1 1 89 80" fill="none" stroke={color} strokeOpacity=".6" />
      <text x="60" y="54" fill={color} fontSize="14" textAnchor="middle">{rpm ? 'RPM' : 'km/h'}</text>
      <text x="60" y="71" fill="#d4e6f3" fontSize="11" textAnchor="middle">{rpm ? '×1000' : 'SPEED'}</text>
      <text x="22" y="101" fill="#b9cedf" textAnchor="middle" fontSize="11">0</text>
      <text x="98" y="101" fill="#b9cedf" textAnchor="middle" fontSize="11">{rpm ? '6' : '140'}</text>
      <path d="M44 101H76" stroke="#557186" strokeWidth="4"/>
      <path data-field={rpm ? 'fuel' : 'heat'} d="M44 96V106" stroke={color} strokeWidth="4"/>
      <text x="60" y="91" fill="#d7f3ff" textAnchor="middle" fontSize="10">{rpm ? '연료' : '수온'}</text>
    </svg>
  )
}

export function Cockpit({ manual, sedan, inspect, action }: {
  manual: boolean; sedan: boolean; inspect: (on:boolean)=>void; action: (code: string) => void
}) {
  const [menu, open] = useState('')
  useEffect(() => {
    inspect(menu === 'gear')
    return () => inspect(false)
  }, [menu, inspect])
  useEffect(() => {
    if (!menu) return
    const dismiss = (e: Event) => {
      if (!(e.target instanceof Element && e.target.closest('.switches, .pedal'))) open('')
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [menu])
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
      <div className="driver">
      <div className="dash">
        {sedan ? <ArcGauge rpm /> : <Dial max={6} step={1} red={4} unit="×1000" name="rpmNeedle" small={['fuel', 'E', 'F']} />}
        <div className="cluster">
          <div className="readings">
            <strong data-field="gear" />
            <b data-field="speed" /> km/h <span data-field="rpm" />
          </div>
          <div className="lamps">
            {LAMPS.map(([key, label, Icon]) => (
              <i key={key} data-lamp={key} title={label}>
                <Icon size={17} />
              </i>
            ))}
          </div>
          <div data-field="status" />
          <div className="details">
            <span data-field="grade" />　<span data-field="steer" />　<span data-field="checks" />
          </div>
        </div>
        {sedan ? <ArcGauge rpm={false} /> : <Dial max={140} step={20} unit="km/h" name="speedNeedle" small={['heat', 'C', 'H']} />}
      </div>
      <div className="wheel" data-input="wheel" aria-label="핸들">
        <svg viewBox="0 0 200 200" data-field="wheel">
          <defs>
            <pattern id="pores" width="2" height="2" patternUnits="userSpaceOnUse">
              <circle cx=".5" cy=".5" r=".32" fill="#000" />
              <circle cx="1.5" cy="1.5" r=".27" fill="#000" />
            </pattern>
            <linearGradient id="rim" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#565b61" />
              <stop offset=".45" stopColor="#2a2d31" />
              <stop offset="1" stopColor="#15171a" />
            </linearGradient>
            <radialGradient id="pad" cx=".5" cy=".3" r=".8">
              <stop offset="0" stopColor="#44484d" />
              <stop offset="1" stopColor="#1c1e21" />
            </radialGradient>
            <radialGradient id="leather" r=".5">
              <stop offset=".79" stopColor="#05070b" />
              <stop offset=".86" stopColor="#30353b" />
              <stop offset=".93" stopColor="#666e75" />
              <stop offset="1" stopColor="#191c22" />
            </radialGradient>
            <linearGradient id="metal" x2=".2" y2="1">
              <stop stopColor="#eff4ff" />
              <stop offset=".4" stopColor="#6c747c" />
              <stop offset=".65" stopColor="#bbc4ca" />
              <stop offset="1" stopColor="#353943" />
            </linearGradient>
            <radialGradient id="glove" cx=".45" cy=".02" r=".93">
              <stop stopColor="#91969b" />
              <stop offset=".28" stopColor="#474d56" />
              <stop offset=".75" stopColor="#23262e" />
              <stop offset="1" stopColor="#090c11" />
            </radialGradient>
          </defs>
          <g className="spokes">
          <path
            d="M22 88 Q60 94 72 84 H128 Q140 94 178 88 L178 108 Q140 112 130 128 L112 178 H88 L70 128 Q60 112 22 108Z"
            fill="url(#pad)"
            stroke="#0c0d0f"
            strokeWidth="2"
          />
          <path d="M34 106 Q65 109 77 119 L96 174 H104 L123 119 Q135 109 166 106 L166 110 Q135 115 128 124 L111 178 H89 L72 124 Q65 115 34 110Z" fill="url(#metal)" />
          </g>
          <circle cx="100" cy="100" r="82" fill="none" stroke="#08090a" strokeWidth="17" />
          <circle cx="100" cy="100" r="82" fill="none" stroke="url(#rim)" strokeWidth="15" />
          <circle cx="100" cy="100" r="82" fill="none" stroke="url(#leather)" strokeWidth="15" opacity=".73" />
          <circle
            cx="100"
            cy="100"
            r="77"
            fill="none"
            stroke="#a5aab0"
            strokeWidth=".65"
            strokeDasharray="2 1"
            opacity=".5"
          />
          <circle cx="100" cy="100" r="82" fill="none" stroke="url(#pores)" strokeWidth="14" opacity=".32" />
          <rect x="71" y="80" width="58" height="46" rx="17" fill="url(#pad)" stroke="#0b0c0d" strokeWidth="1.5" />
          <path d="M80 91 Q100 84 120 91" stroke="#fff" opacity=".16" fill="none" strokeWidth="2" />
          <path d="M88 105 Q88 97 95 97 L98 101 V109 L95 113 Q88 113 88 105Z M103 100 Q107 105 103 110 M108 97 Q114 105 108 113" stroke="#9ba1a7" strokeWidth="2" fill="none" />
          <path d="M100 10 V26" stroke="#e6b768" strokeWidth="3.5" />
        </svg>
        <svg viewBox="0 0 200 200" className="grip">
          {[0, 1].map((i) => (
            <g key={i} transform={i ? 'translate(200 0) scale(-1 1)' : ''}>
              <path d="M4 110 L26 116 L37 187 L-14 179Z" fill="url(#pad)" stroke="#0d1013" />
              <path d="M2 90 Q0 79 5 74 L13 67 Q19 63 25 68 L31 76 L36 100 L27 118 L26 128 L3 123 L6 110Z"
                fill="url(#glove)" stroke="#14151a" />
              {[0,1,2,3].map(j => (
                <g key={j} transform={`translate(${5 - j} ${67+j*9}) rotate(${-14+j*5} 12 5)`}>
                  <rect width="24" height="12" rx="5" fill="url(#glove)" />
                  <path d="M4 3 Q9 0 18 2" stroke="#edf2ff" strokeOpacity=".28" fill="none" />
                </g>
              ))}
              <path d="M4 102 Q17 98 22 89 Q25 85 24 77 Q24 70 30 72 L42 83 Q45 91 38 92 L32 89 Q34 104 25 115 L4 112Z"
                fill="url(#glove)" stroke="#181b21" strokeWidth=".8" />
              <path d="M7 107 Q23 103 26 91 M27 77 L37 86" fill="none" stroke="#a1a7ac" strokeDasharray="1 2" />
              <path d="M4 111 L29 116 L26 130 L1 125Z" fill="url(#rim)" stroke="#080b0d" />
              <path d="M5 116 L26 120" stroke="#c79349" strokeWidth="1.3" />
            </g>
          ))}
        </svg>
      </div>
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
            <kbd>{key === 'clutch' ? 'Space' : key === 'brake' ? 'S' : 'W'}</kbd>
            <b>{name}</b>
            <span />
          </div>
        ))}
      <div className="starter" role="group" aria-label="출발 장치">
        <button data-field="beltButton" aria-label="안전띠" title="안전띠 · B" {...activate(() => action('KeyB'))}>
          <UserRoundX size={18} /><span>안전띠</span>
        </button>
        <button data-field="ignition" aria-label="시동" title="시동 · I" {...activate(() => action('KeyI'))}>
          <Power size={19} /><span>시동</span>
        </button>
        <button data-field="parkButton" aria-label="주차브레이크" title="주차브레이크 · P" {...activate(() => action('KeyP'))}>
          <CircleParking size={19} /><span>주차</span>
        </button>
      </div>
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
        <button className="shiftButton" title={sedan ? '센터 콘솔 기어' : '대시보드 기어'} {...activate(() => toggle('gear'))} aria-expanded={menu === 'gear'}>
          <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d={manual ? 'M5 5v14M12 5v14M19 5v14M5 12h14' : 'M7 4h10v6H7zM12 10v10M7 20h10'} />
          </svg>
          기어
        </button>
        {menu && (
          <div className={'popup ' + menu + (manual ? ' stick' : ' auto')} role="group" aria-label={menu === 'gear' ? '기어 선택' : '차량 장치'}>
            {menu === 'gear' && <small className="selectorLabel">{sedan ? '센터 콘솔' : '대시보드'} · {manual ? '수동 5단' : '자동'}</small>}
            {menu === 'device'
              ? [
                  ['KeyB', '안전띠'],
                  ['KeyI', '시동'],
                  ['KeyP', '주차브레이크'],
                  ['KeyF', '전조등'],
                  ['KeyT', '와이퍼'],
                  ['KeyO', '차문'],
                  ['KeyG', '경적'],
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
              : (manual ? ['1', '3', '5', 'N', '2', '4', 'R'] : [...selectors]).map((g) => (
                  <button
                    key={g}
                    data-shift={g}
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
