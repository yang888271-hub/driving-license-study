import type { Question, TestItem } from './types'

/** 기능·도로주행 채점 항목 ID별 관련 학과 주제와 핵심 검색어 */
const ITEM_RULES: Record<string, { topics?: string[]; words: string[] }> = {
  skill_gear: { topics: ['차량관리·친환경'], words: ['변속', '기어', '클러치', '수동'] },
  skill_light: { topics: ['악천후·야간'], words: ['전조등', '상향등', '하향등', '등화'] },
  skill_signal_op: { topics: ['앞지르기·차로'], words: ['방향지시등', '신호'] },
  skill_wiper: { topics: ['악천후·야간'], words: ['와이퍼', '빗길', '비', '안개'] },
  skill_lane: { topics: ['앞지르기·차로'], words: ['차선', '중앙선', '진로'] },
  skill_sudden: { topics: ['사고·응급'], words: ['비상점멸등', '급제동', '돌발', '정지'] },
  skill_slope: { topics: ['주차·정차'], words: ['경사로', '비탈길', '오르막', '밀림'] },
  skill_turn: { topics: ['교차로'], words: ['좌회전', '우회전', '방향지시등'] },
  skill_accel: { topics: ['앞지르기·차로'], words: ['속도', '가속', '변속'] },
  skill_cross: { topics: ['교차로'], words: ['교차로', '신호', '정지선'] },
  skill_park: { topics: ['주차·정차'], words: ['주차', '주차브레이크', '후진'] },
  skill_blinker: { topics: ['앞지르기·차로'], words: ['방향지시등', '출발', '진로'] },
  skill_dq_belt: { topics: ['면허·벌점'], words: ['안전띠', '좌석안전띠'] },
  skill_dq_redlight: { topics: ['교차로'], words: ['적색', '신호위반', '정지선', '교차로'] },
  road_dq_belt: { topics: ['면허·벌점'], words: ['안전띠', '좌석안전띠'] },
  road_dq_signal: { topics: ['교차로'], words: ['적색', '신호', '정지선', '교차로'] },
  road_dq_zone: { topics: ['어린이·보호구역'], words: ['어린이보호구역', '어린이', '30'] },
  road_dq_center: { topics: ['앞지르기·차로'], words: ['중앙선', '침범'] },
  road_dq_speed: { topics: ['고속도로', '앞지르기·차로'], words: ['제한속도', '최고속도', '과속'] },
  road_dq_pedestrian: { topics: ['보행자·횡단보도'], words: ['횡단보도', '보행자', '일시정지'] },
  road_dq_emergency: { topics: ['긴급자동차'], words: ['긴급자동차', '구급차', '양보', '사이렌'] },
  road_dq_schoolbus: { topics: ['어린이·보호구역'], words: ['어린이통학버스', '통학버스', '일시정지'] },
  road_23: { topics: ['교차로', '보행자·횡단보도'], words: ['우회전', '사각', '보행자'] },
  road_25: { topics: ['앞지르기·차로'], words: ['진로변경', '차로', '우회전', '좌회전'] },
  road_26: { topics: ['앞지르기·차로'], words: ['앞지르기', '추월', '좌측'] },
  road_29: { topics: ['앞지르기·차로'], words: ['진로변경', '안전확인', '사각지대'] },
  road_30: { topics: ['앞지르기·차로'], words: ['방향지시등', '진로변경', '30m'] },
  road_31: { topics: ['앞지르기·차로'], words: ['방향지시등', '30m', '30미터'] },
  road_35: { topics: ['교차로', '앞지르기·차로'], words: ['교차로', '진로변경', '실선'] },
  road_38: { topics: ['교차로'], words: ['신호기', '없는', '교차로', '일시정지'] },
  road_41: { topics: ['교차로'], words: ['교차로', '정차', '꼬리물기'] },
  road_42: { topics: ['교차로'], words: ['교차로', '우선', '양보', '선진입'] },
  road_43: { topics: ['보행자·횡단보도'], words: ['횡단보도', '정지선', '서행'] },
  road_44: { topics: ['주차·정차'], words: ['주차브레이크', '주차', '정차'] },
}

/**
 * 기능·도로주행에서 감점된 항목 ID 목록을 받아 관련성이 높은 보통면허 학과 문항을 추려 돌려준다.
 */
export function relatedTheoryQuestions(
  itemIds: string[],
  itemById: Map<string, TestItem>,
  bank: Question[],
  limit = 12,
): Question[] {
  const uniqueIds = [...new Set(itemIds)]
  if (!uniqueIds.length) return []

  const topics = new Set<string>()
  const words = new Set<string>()
  for (const id of uniqueIds) {
    const rule = ITEM_RULES[id]
    if (rule) {
      rule.topics?.forEach((t) => topics.add(t))
      rule.words.forEach((w) => words.add(w))
    }
    const it = itemById.get(id)
    if (it) {
      const tokens = `${it.name} ${it.category}`
        .split(/[\s·,/()]+/)
        .filter((w) => w.length >= 2 && !['미실시', '미이행', '위반', '금지', '항목', '기타', '실격'].includes(w))
      tokens.forEach((w) => words.add(w))
    }
  }

  const scored: { q: Question; score: number }[] = []
  for (const q of bank) {
    if (q.group !== 'common' || q.type === 'video') continue
    let score = 0
    for (const t of q.topics) if (topics.has(t)) score += 3
    const body = `${q.text} ${q.explanation ?? ''}`
    for (const w of words) if (body.includes(w)) score += 2
    if (score > 0) scored.push({ q, score })
  }

  scored.sort((a, b) => b.score - a.score || a.q.no - b.q.no)
  return scored.slice(0, limit).map((x) => x.q)
}
