import { useRef, useState } from 'react'
import type { QType, Settings as S } from '../lib/types'
import { patchSettings } from '../lib/db'
import { downloadBackup, importAll, parseBackup, resetAll } from '../lib/backup'
import { LICENSE, REAL_SLOTS, TYPE_LABEL, TYPES } from '../lib/exam'
import { dday, ymd } from '../lib/date'
import { Modal, Page, Pick } from '../ui/kit'
import { useData } from '../ui/data'

const EXAMS = [['theory', '학과시험'], ['skill', '기능시험'], ['road', '도로주행']] as const

export default function Settings() {
  const { settings: s, meta, criteria, today, bank } = useData()
  const file = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>()
  const [ask, setAsk] = useState(false)
  const slots = s.pointsPerType
  const total = TYPES.reduce((a, t) => a + slots[t].count * slots[t].points, 0), count = TYPES.reduce((a, t) => a + slots[t].count, 0)
  const setSlot = (t: QType, k: 'count' | 'points', v: string) => { const n = Math.max(0, Math.min(k === 'count' ? 40 : 20, Math.floor(Number(v) || 0))); void patchSettings({ pointsPerType: { ...slots, [t]: { ...slots[t], [k]: n } } }) }
  const onFile = async (f?: File) => {
    if (!f) return
    try {
      const b = parseBackup(await f.text())
      if (!window.confirm(`${b.exportedAt.slice(0, 10)}에 내보낸 기록으로 바꿀까요? 지금 기기에 있는 기록은 사라져요.`)) return
      await importAll(b); setMsg({ ok: true, text: `기록을 가져왔어요. 풀이 ${b.data.attempts.length}건, 오답 ${b.data.cards.length}개, 연습 ${b.data.logs.length}건이에요.` })
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : '가져오지 못했어요.' }) } finally { if (file.current) file.current.value = '' }
  }
  return (
    <Page title="설정">
      <section className="card space-y-5">
        <h2 className="h2">시험 목표와 일정</h2>
        <Pick label="면허 종류" value={s.licenseType} onChange={v => patchSettings({ licenseType: v })} options={(Object.keys(LICENSE) as S['licenseType'][]).map(v => ({ v, label: LICENSE[v].label, sub: `${LICENSE[v].pass}점` }))} />
        <div><h3 className="eyebrow mb-2">시험 예정일</h3>
          <ul className="divide-y divide-line">{EXAMS.map(([k, name]) => (
            <li key={k} className="py-2.5 flex flex-wrap items-center gap-x-3 gap-y-2"><span className="font-semibold w-18">{name}</span>
              <input type="date" aria-label={`${name} 예정일`} className="field flex-1 min-w-36" value={s.examDates[k]} onChange={e => patchSettings({ examDates: { ...s.examDates, [k]: e.target.value } })} />
              <span className="font-extrabold text-blue tabular-nums w-14 text-right">{s.examPassed[k] ? '' : s.examDates[k] && dday(s.examDates[k], today)}</span>
              <label className="flex items-center gap-2 min-h-11 text-sm font-medium cursor-pointer"><input type="checkbox" className="size-5 accent-blue" checked={s.examPassed[k]} onChange={e => patchSettings({ examPassed: { ...s.examPassed, [k]: e.target.checked } })} />합격</label></li>))}</ul></div>
      </section>
      <section className="card space-y-5">
        <h2 className="h2">화면과 학습</h2>
        <Pick label="화면 색" value={s.theme} onChange={v => patchSettings({ theme: v })} options={[{ v: 'system', label: '기기 설정대로' }, { v: 'light', label: '밝게' }, { v: 'dark', label: '어둡게' }]} />
        <Pick label="글자 크기" value={s.textSize} onChange={v => patchSettings({ textSize: v })} options={[{ v: 'normal', label: '보통' }, { v: 'large', label: '크게' }]} />
        <label className="flex items-start gap-3 cursor-pointer"><input type="checkbox" className="size-5 mt-0.5 accent-blue shrink-0" checked={s.includeVideo} onChange={e => patchSettings({ includeVideo: e.target.checked })} /><span><b className="font-semibold">모의고사에 동영상 문항 넣기</b><span className="block text-sm text-sub mt-0.5">영상은 앱에 없어서 공단 누리집에서 봐야 해요. 끄면 같은 배점의 문장형으로 대신 나와요.</span></span></label>
      </section>
      <details className="card py-0"><summary className="font-bold min-h-13 flex items-center">모의고사 문항 수와 배점</summary>
        <p className="text-sm text-sub">공단 문서가 아니라 수험 정보에 알려진 값이에요. 다르면 여기서 바꿔 주세요. 점수는 100점 만점으로 환산해요.</p>
        <table className="w-full my-2"><thead className="text-sm text-sub"><tr><th className="text-left font-medium">유형</th><th className="font-medium">문항</th><th className="font-medium">배점</th></tr></thead>
          <tbody>{TYPES.map(t => <tr key={t}><td className="py-1">{TYPE_LABEL[t]}</td>{(['count', 'points'] as const).map(k => <td key={k} className="py-1 pl-2 w-20"><input type="number" inputMode="numeric" min={0} aria-label={`${TYPE_LABEL[t]} ${k === 'count' ? '문항 수' : '배점'}`} className="field text-center px-1" value={slots[t][k]} onChange={e => setSlot(t, k, e.target.value)} /></td>)}</tr>)}</tbody></table>
        <div className="flex items-center justify-between pb-4"><p className="tabular-nums font-semibold">모두 {count}문항, {total}점</p><button className="btn" onClick={() => patchSettings({ pointsPerType: REAL_SLOTS })}>처음 값으로</button></div>
      </details>
      <section className="card">
        <h2 className="h2">기록 백업</h2><p className="text-sm text-sub">기록은 이 기기의 브라우저에만 있어요. 기기를 바꾸거나 브라우저 데이터를 지우기 전에 내보내 두세요. 시뮬레이션 점수와 감점 내역은 백업에 포함되며, 다시 보기는 제외됩니다.</p>
        <div className="flex flex-wrap gap-2 mt-3"><button className="btn btn-main" onClick={downloadBackup}>내보내기</button><button className="btn" onClick={() => file.current?.click()}>가져오기</button><button className="btn btn-danger ml-auto" onClick={() => setAsk(true)}>기록 초기화</button></div>
        <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={e => onFile(e.target.files?.[0])} aria-label="기록 파일" />
        {msg && <p role="status" className={`mt-3 font-semibold ${msg.ok ? 'text-green' : 'text-red'}`}>{msg.text}</p>}
      </section>
      <section className="card text-[0.9375rem]">
        <h2 className="h2 mb-1">데이터 출처와 기준일</h2>
        <dl className="space-y-2">
          <div><dt className="font-semibold">학과 문제은행</dt><dd className="text-sub">출처: 한국도로교통공단 (안전운전 통합민원), 공공데이터포털<br />{meta.effective.replaceAll('-', '. ')}. 시행본, {bank.length.toLocaleString()}문항</dd></div>
          {(['skill', 'road'] as const).map(k => <div key={k}><dt className="font-semibold">{k === 'skill' ? '기능시험' : '도로주행'} 채점기준</dt><dd className="text-sub">{criteria[k].meta.lawRef}<br />{criteria[k].meta.checked}에 국가법령정보센터 현행본과 대조, 문장은 짧게 풀어 썼어요</dd></div>)}
        </dl>
        <p className="text-sm text-sub mt-3">과목영역과 주제는 자동 분류예요. 코스 동작 순서는 참고용이니 시험장이나 학원 안내를 먼저 따라 주세요. 공단이 만든 앱이 아니에요.</p>
      </section>
      <Modal open={ask} onClose={() => setAsk(false)} title="기록을 모두 지울까요?">
        <p>풀이 기록, 오답노트, 연습 기록, 메모, 설정이 모두 사라지고 되돌릴 수 없어요. 먼저 내보내기를 해 두는 걸 권해요.</p>
        <div className="flex gap-2 mt-4"><button className="btn flex-1" onClick={() => setAsk(false)}>그만두기</button><button className="btn flex-1 bg-red text-card border-red" onClick={async () => { await resetAll(); setAsk(false); setMsg({ ok: true, text: `${ymd()} 기록을 모두 지웠어요.` }) }}>모두 지우기</button></div>
      </Modal>
    </Page>
  )
}
