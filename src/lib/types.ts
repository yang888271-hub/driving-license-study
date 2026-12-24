export type QType = 'text1' | 'text2' | 'photo' | 'illust' | 'sign' | 'video'
export type Subject = '교통법규' | '안전운전' | '표지' | '신호'
export interface Img { src: string; w: number; h: number }

export interface Question {
  id: string; no: number; text: string; choices: string[]; answer: number[]
  subject: Subject; type: QType; topics: string[]; group: 'common' | 'heavy'
  explanation: string | null; image: Img | null; conditions: string[]; explanationImage: Img | null; source: string
}
export interface BankMeta { version: string; source: string; publisher: string; effective: string; count: number }

export type TestKind = 'skill' | 'road'
export interface TestItem {
  id: string; test: TestKind; category: string; name: string; penalty: number; condition: string
  disqualify: boolean; repeatable: boolean; tip: string | null; lawRef: string
}
export interface Course { id: string; name: string; summary: string; steps: string[]; manual?: string; items: string[] }
export interface Criteria {
  meta: { test: TestKind; title: string; passScore: number; revised: string; checked: string; lawRef: string }
  items: TestItem[]; courses?: Course[]
}

export type AttemptMode = 'mock' | 'practice' | 'review'
export interface AnswerRecord { questionId: string; chosen: number[]; correct: boolean; points?: number }
export interface Attempt {
  id?: number; mode: AttemptMode; title?: string; startedAt: number; finishedAt: number
  answers: AnswerRecord[]; score: number | null; passed: boolean | null; passLine?: number
}
export interface ReviewCard {
  refId: string; box: number; nextDue: string; wrongCount: number; lastSeen: number; learned: 0 | 1
}
export interface Mark { itemId: string; count: number }
export interface PracticeLog {
  source?:'manual'|'sim';simId?:number;summary?:import('../sim/core/run').Summary
  id?: number; test: TestKind; date: string; course: string; marks: Mark[]; score: number; disqualified: boolean; memo: string; createdAt: number
}

export type License = '1m' | '1a' | '2a' | '2m'
export interface Slot { count: number; points: number }
export interface Settings {
  licenseType: License
  examDates: { theory: string; skill: string; road: string }
  examPassed: { theory: boolean; skill: boolean; road: boolean }
  pointsPerType: Record<QType, Slot>
  includeVideo: boolean
  theme: 'system' | 'light' | 'dark'
  textSize: 'normal' | 'large'
}

/** 풀다 만 모의고사. 새로고침하거나 앱을 닫아도 이어서 풀 수 있어요. */
export interface MockSession {
  ids: string[]; points: number[]; chosen: Record<string, number[]>; flagged: string[]
  idx: number; startedAt: number; deadline: number; title: string
}
/** 풀다 만 연습·복습 */
export interface DrillSession {
  mode: 'practice' | 'review'; title: string; ids: string[]; idx: number; attemptId: number | null; correct: number; done: number
}
