export interface Circuit {
  id: string
  name: string
  locality: string
  country: string
  /** IANA 时区名，如 Europe/London */
  timezone?: string
  lat?: number
  lng?: number
  url?: string
  lengthKm?: number
  corners?: number
}

export type SessionKind =
  | 'fp1'
  | 'fp2'
  | 'fp3'
  | 'sprint_qualifying'
  | 'sprint'
  | 'qualifying'
  | 'race'

export interface Session {
  kind: SessionKind
  startsAt: string
  status: 'scheduled' | 'live' | 'finished'
}

export interface PodiumEntry {
  position: number
  driverId: string
  name: string
  team: string
}

export interface Race {
  season: number
  round: number
  name: string
  circuit: Circuit
  date: string
  time?: string
  status: 'upcoming' | 'live' | 'finished'
  sessions?: Session[]
  podium?: PodiumEntry[]
}

export interface Result {
  position: number | null
  driverId: string
  driverName: string
  constructorId: string
  team: string
  grid?: number
  laps?: number
  status: string
  points: number
  fastestLap: boolean
  timeMs?: number
  bestLapMs?: number
  q1Ms?: number
  q2Ms?: number
  q3Ms?: number
}

export interface DriverStanding {
  position: number
  driverId: string
  name: string
  constructorId?: string
  team?: string
  points: number
  wins: number
  podiums: number
}

export interface ConstructorStanding {
  position: number
  teamId: string
  name: string
  points: number
  wins: number
  podiums: number
  nationality?: string
}

export interface Driver {
  id: string
  code?: string
  firstName: string
  lastName: string
  number?: number
  nationality: string
  dob?: string
  url?: string
  teamId?: string
  team?: string
  points: number
  position: number
}

export interface Constructor {
  id: string
  name: string
  nationality: string
  url?: string
  points: number
  position: number
}

/** 赛道历届分站冠军（race_history 一行） */
export interface CircuitHistoryEntry {
  season: number
  round: number
  name: string
  date: string
  winnerDriverId?: string
  winnerName: string
  winnerTeam?: string
  winnerTeamId?: string
  poleName?: string
  fastestLapName?: string
}

export interface CompareRound {
  round: number
  name: string
  date?: string
}

export interface RecentPoints {
  round: number
  points: number
  participated: boolean
}

export interface CompareSide {
  id: string
  name: string
  teamId?: string
  teamName?: string
  code?: string
  number?: number
  nationality?: string
  position?: number
  points: number
  wins: number
  podiums: number
  poles?: number | null
  fastestLaps?: number | null
  avgGrid?: number | null
  avgFinish?: number | null
  dnfs?: number | null
  sampleRaces: number
  recent: RecentPoints[]
}

export interface CompareResponse {
  season: number
  type: 'drivers' | 'teams'
  rounds: CompareRound[]
  a: CompareSide
  b: CompareSide
}

export const SESSION_LABEL: Record<SessionKind, string> = {
  fp1: '一练',
  fp2: '二练',
  fp3: '三练',
  sprint_qualifying: '冲刺排位',
  sprint: '冲刺赛',
  qualifying: '排位赛',
  race: '正赛',
}
