import { useState } from 'react'
import { detect, loadPad, sample, type Binding, type Pad } from '../input/gamepad'
export function Connect({ manual }: { manual: boolean }) {
  const [pad, set] = useState(loadPad)
  const [base, begin] = useState<{ id: string; values: number[] }>()
  const [bindings, record] = useState<Binding[]>([])
  const [error, report] = useState('')
  function save(p: Pad | null) {
    localStorage.setItem('sim.pad', JSON.stringify(p))
    set(p)
    begin(undefined)
    record([])
    report('')
  }
  function scan() {
    const input = Array.from(navigator.getGamepads?.() ?? []).find(
      (p) => p?.connected && (!base || p.id === base.id),
    )
    if (!input) {
      report('연결한 장치의 버튼을 한 번 누른 뒤 다시 시도하세요.')
      return
    }
    const values = sample(input)
    report('')
    if (!base) {
      begin({ values, id: input.id })
      return
    }
    const binding = detect(base.values, values)
    if (
      !binding ||
      bindings.some(
        (b) =>
          b.index === binding.index && Math.sign(b.full - b.rest) === Math.sign(binding.full - binding.rest),
      )
    ) {
      report('다른 축을 놓고 지정한 축만 끝까지 움직이세요.')
      return
    }
    const next = [...bindings, binding]
    if (next.length === (manual ? 4 : 3)) save({ id: input.id, bindings: next })
    else record(next)
  }
  return (
    <details className="card py-0">
      <summary className="min-h-13 font-bold">
        <span>게임패드 · 레이싱 휠</span>
        {pad && <span className="chip bg-green-soft text-green ml-1">설정됨</span>}
      </summary>
      <div className="pb-4 space-y-2.5">
        <p className="text-sm text-sub">
          {pad
            ? pad.id
            : base
              ? [
                  '핸들을 오른쪽 끝까지 돌리세요',
                  '가속을 끝까지 밟으세요',
                  '제동을 끝까지 밟으세요',
                  '클러치를 끝까지 밟으세요',
                ][bindings.length]
              : '핸들과 페달을 한 번씩 끝까지 움직였다가, 핸들은 가운데 두고 페달은 모두 놓고 누르세요.'}
        </p>
        {error && <p className="text-sm font-semibold text-red">{error}</p>}
        <div className="flex flex-wrap gap-2">
          {!pad && (
            <button className="btn btn-main" onClick={scan}>
              {base ? '이 위치 등록' : '장치 연결'}
            </button>
          )}
          {(pad || base) && (
            <button className="btn" onClick={() => save(null)}>
              연결 설정 해제
            </button>
          )}
        </div>
      </div>
    </details>
  )
}
