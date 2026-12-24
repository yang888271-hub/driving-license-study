import { CheckCircle2 } from 'lucide-react'
import type { License } from '../../lib/types'
import { LICENSE } from '../../lib/exam'
import { examCar, examCars } from '../core/examCar'

function Silhouette({ sedan }: { sedan: boolean }) {
  return (
    <svg viewBox="0 0 196 78" aria-hidden="true" className="mx-auto w-full max-w-48">
      <ellipse cx="98" cy="68" rx="87" ry="5" fill="#243747" opacity=".14" />
      {sedan ? (
        <>
          <path
            fill="#ecf3fa"
            stroke="#688297"
            strokeWidth="1.6"
            d="M10 57 12 40 41 34 72 15 Q94 9 122 15 L154 34 Q184 37 186 47 L186 58 165 61 23 61Z"
          />
          <path fill="#334f69" d="M52 34 75 18Q94 14 119 18L142 34Z" />
          <path fill="#6992ae" d="M56 33 76 19 106 17 87 33Z" />
          <path stroke="#cedce8" strokeWidth="4" d="M95 16 92 35" />
          <path fill="#b2cadb" d="M11 51 184 48 183 57 15 59Z" />
          <path stroke="#7894ab" d="M94 36 93 57M58 36 61 57M135 36 130 57" />
          <path stroke="#405e75" strokeWidth="2" d="M65 40h8m28 0h8" />
          <path fill="#e65e43" d="M12 40 33 41 23 47H12Z" />
          <path fill="#ffc247" d="M161 40 182 42 186 48 174 47Z" />
        </>
      ) : (
        <>
          <path fill="#38475a" d="M13 47h161v15H13z" />
          <path
            fill="#edf5fb"
            stroke="#688297"
            strokeWidth="1.6"
            d="M11 25H119V48H11ZM120 8H158Q165 8 169 17L184 42V60H120Z"
          />
          <path fill="#365774" d="M128 12H157Q162 12 165 18L173 33H128Z" />
          <path fill="#799db4" d="M130 14H156L140 31H130Z" />
          <path fill="#b6cedd" d="M12 41H118V47H12ZM121 45H183V56H121Z" />
          <path stroke="#829db1" strokeWidth="2" d="M17 26V45M48 26V45M81 26V45M111 26V45" />
          <path stroke="#405e75" strokeWidth="3" d="M130 39h9m34-11h6v8" />
          <path fill="#ffc247" d="M177 42H184V51H177Z" />
          <path fill="#e65e43" d="M11 49H21V54H11Z" />
        </>
      )}
      <path fill="#f8b62a" d="M83 7H108V14H83Z" transform={sedan ? '' : 'translate(47 -7)'} />
      {(sedan ? [43, 151] : [43, 150]).map((x) => (
        <g key={x}>
          <circle cx={x} cy="58" r="13" fill="#1d2b39" />
          <circle cx={x} cy="58" r="7" fill="#aec1d0" />
          <circle cx={x} cy="58" r="3" fill="#536b81" />
        </g>
      ))}
    </svg>
  )
}

export function ExamCarPicker({ value, onChange }: { value: License; onChange: (id: License) => void }) {
  const selected = examCar(value)
  const manual = LICENSE[value].manual
  return (
    <fieldset className="grid min-w-0 gap-3">
      <legend className="sr-only">시험 차량 선택</legend>
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="h2">시험 차량</span>
        <span className="chip bg-blue-soft text-blue font-bold" aria-live="polite">
          {LICENSE[value].label}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2.5" role="group" aria-label="차종">
        {examCars.map((car) => (
          <button
            key={car.category}
            type="button"
            aria-pressed={car === selected}
            onClick={() => onChange(manual ? car.manual : car.auto)}
            className="relative rounded-2xl border-2 border-line bg-sunk/70 p-3 text-center transition duration-150 hover:border-blue/40 aria-pressed:border-blue aria-pressed:bg-blue-soft/75"
          >
            {car === selected && <CheckCircle2 aria-hidden size={18} className="absolute right-2.5 top-2.5 text-blue" />}
            <span className="text-xs font-semibold text-sub block">{car.category}</span>
            <div className="my-1.5">
              <Silhouette sedan={car.sedan} />
            </div>
            <b className="text-sm font-bold">{car.name}</b>
          </button>
        ))}
      </div>
      <div className="seg grid-cols-2" role="group" aria-label="변속기">
        <button type="button" aria-pressed={manual} onClick={() => onChange(selected.manual)}>
          수동 변속기
        </button>
        <button type="button" aria-pressed={!manual} onClick={() => onChange(selected.auto)}>
          자동 변속기
        </button>
      </div>
      <div className="rounded-xl bg-sunk px-3.5 py-2.5 text-xs sm:text-sm text-sub space-y-0.5" aria-live="polite">
        <p className="font-semibold text-ink">
          {selected.sedan ? '낮은 시점 · 보닛이 보이는 승용차' : '높은 시점 · 앞이 짧은 1톤 화물차'}
        </p>
        <p>{manual ? '클러치 포함 3페달 · 1~5단과 후진' : '가속·제동 2페달 · P / R / N / D'}</p>
      </div>
      <small className="text-xs text-sub">대표 연습 차량이에요. 실제 차종과 변속기는 시험장마다 다를 수 있어요.</small>
    </fieldset>
  )
}
