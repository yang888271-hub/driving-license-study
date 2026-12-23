import type { Vehicle, ControlState } from './vehicle'
import type { Config } from './track'
import type { Incident } from '../judge/events'
export type Sample = {
  s: number
  actors?: import('../traffic/city').Actor[]
  a: Vehicle
  c: ControlState
  t: number
}
export interface Summary {
  cfg: Config
  events: Incident[]
  paused: boolean
  duration: number
  phase: number
}
export interface Run {
  id?: number
  frames: Sample[]
}
