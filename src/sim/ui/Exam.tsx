import { examCar } from '../core/examCar'
import { LICENSE } from '../../lib/exam'
import type { Session } from '../session'

export const WEATHER = { clear: '맑은 낮', sunset: '노을', rain: '비', snow: '눈', fog: '안개', night: '밤' }
export const EXTRAS = [
  ['wind', '옆바람', '차가 옆으로 밀려요. 핸들을 조금씩 바로잡으세요.'],
  ['load', '짐 가득', '늦게 출발하고 정지거리가 길어져요.'],
  ['flat', '타이어 공기압 부족', '차가 오른쪽으로 쏠리고 접지력이 줄어요.'],
  ['dash', '갑자기 나오는 보행자', '길가에 세운 차 뒤에서 아이가 뛰어나올 수 있어요. 도로주행에만 적용돼요.'],
] as const
/** 날씨와 켜 둔 조건을 한 줄로 */
export const conditions = (cfg: Session['cfg']) =>
  [WEATHER[cfg.weather ?? 'clear'], ...EXTRAS.filter(([k]) => cfg[k] && k !== 'dash').map(([, name]) => name)].join(' · ')
/** 응시번호와 차량은 주행마다 정해지는 가상의 값이다. */
export function ticket(cfg: Session['cfg']) {
  return { number: String(1000 + (cfg.seed % 9000)), car: (cfg.seed % 12) + 1 + '호차' }
}
export function Boarding({ session: { cfg, track }, board }: { session: Session; board: () => void }) {
  const { number, car } = ticket(cfg)
  const rows = [
    ['응시번호', number],
    ['종별', LICENSE[cfg.license].label],
    ['차량', examCar(cfg.license).name + ' · ' + car],
    ['코스', track.route ? track.route.name + ' 노선' : '장내 ' + (track.data.name ?? '1코스')],
    ['날씨', conditions(cfg)],
  ]
  return (
    <article className="boarding">
      <section className="ticket">
        <small>가상 운전면허시험장</small>
        <h2>{cfg.test === 'road' ? '도로주행시험' : '장내기능시험'} 응시표</h2>
        <dl>
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <p>
          {number}번 응시자는 {car}에 탑승해 주세요. 탑승하면 안내에 따라 안전띠를 매고 시동을 거세요.
        </p>
        <button onClick={board}>탑승하기</button>
      </section>
    </article>
  )
}
export function Terminal({ session: { cfg } }: { session: Session }) {
  const { number, car } = ticket(cfg)
  return (
    <div className="terminal">
      <b>
        {car} · {number}
      </b>
      <span data-field="clock">00:00</span>
      <small data-field="place" />
      <em>돌발</em>
    </div>
  )
}
export type WalkSide = 'front' | 'right' | 'rear' | 'left'
const WALK_SIDES: [WalkSide, string, string][] = [
  ['front', '앞 (범퍼·전조등)', '차 앞쪽과 범퍼 아래에 장애물이 없는지 확인했어요.'],
  ['right', '오른쪽 (타이어)', '조수석 쪽 타이어 공기압과 옆 공간을 확인했어요.'],
  ['rear', '뒤 (후미·사각)', '차 뒤쪽 사각지대와 후미등을 확인했어요.'],
  ['left', '왼쪽 (운전석)', '운전석 쪽 타이어와 승차 공간의 안전을 확인했어요.'],
]
export function WalkAround({
  side,
  checked,
  exam,
  flat,
  look,
  enterCar,
}: {
  side: WalkSide
  checked: WalkSide[]
  exam: boolean
  flat?: boolean
  look: (s: WalkSide) => void
  enterCar: () => void
}) {
  const current = WALK_SIDES.find(([k]) => k === side)!
  const lowTire = !exam && flat && side === 'right'
  return (
    <div className="walkaround" role="region" aria-label="탑승 전 차량 주변 점검">
      <div className="walk-head">
        <b>탑승 전 3D 차량 주변 점검 ({checked.length}/4 방향)</b>
        <span>
          {exam
            ? '차량 주변을 확인한 뒤 탑승하세요.'
            : lowTire
              ? '오른쪽 타이어 공기압이 낮아요! 주행 중 쏠림에 대비하세요.'
              : current[2]}
        </span>
      </div>
      <div className="walk-btns">
        {WALK_SIDES.map(([k, label]) => (
          <button key={k} aria-pressed={checked.includes(k)} className={side === k ? 'active' : ''} onClick={() => look(k)}>
            {checked.includes(k) ? '✓ ' : ''}
            {label}
          </button>
        ))}
        <button className="enter" onClick={enterCar}>
          운전석 문 열고 탑승
        </button>
      </div>
    </div>
  )
}
export function Verdict({ text }: { text: string }) {
  return (
    <article className="verdict" role="status">
      <section>
        <small>시험 결과</small>
        <h2 className={text === '합격' ? 'pass' : ''}>{text}</h2>
        <p>{text === '합격' ? '수고하셨습니다. 안전하게 하차해 주세요.' : '하차 후 결과지에서 감점 이유를 확인하세요.'}</p>
      </section>
    </article>
  )
}
