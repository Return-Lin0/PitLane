import type {
  Circuit,
  CompareResponse,
  CompareSide,
  Constructor,
  ConstructorStanding,
  Driver,
  DriverStanding,
  Race,
  Result,
  Session,
} from '../lib/types'

/** /v1/meta 的 data 形状（api.ts 内联定义，types.ts 未单独导出） */
export interface Meta {
  updatedAt: string
}

export interface ApiEnvelope<T> {
  data: T
  meta: { updatedAt: string }
}

export function apiEnvelope<T>(data: T, updatedAt = META_FIXTURE.updatedAt): ApiEnvelope<T> {
  return { data, meta: { updatedAt } }
}

/** 2026 赛季 fixture 的固定“数据更新时间” */
export const META_FIXTURE: Meta = { updatedAt: '2026-12-06T15:00:00Z' }

export const seasonsFixture: number[] = [2026, 2025]

export const circuitAlbertPark: Circuit = {
  id: 'albert_park',
  name: 'Albert Park Grand Prix Circuit',
  locality: 'Melbourne',
  country: 'Australia',
  timezone: 'Australia/Melbourne',
}

export const circuitShanghai: Circuit = {
  id: 'shanghai',
  name: 'Shanghai International Circuit',
  locality: 'Shanghai',
  country: 'China',
  timezone: 'Asia/Shanghai',
}

export const circuitLusail: Circuit = {
  id: 'losail',
  name: 'Lusail International Circuit',
  locality: 'Lusail',
  country: 'Qatar',
  timezone: 'Asia/Qatar',
}

export const circuitYasMarina: Circuit = {
  id: 'yas_marina',
  name: 'Yas Marina Circuit',
  locality: 'Abu Dhabi',
  country: 'UAE',
  timezone: 'Asia/Dubai',
}

export const circuitMonaco: Circuit = {
  id: 'monaco',
  name: 'Circuit de Monaco',
  locality: 'Monte-Carlo',
  country: 'Monaco',
  timezone: 'Europe/Monaco',
}

export const sessionsAustralia: Session[] = [
  { kind: 'fp1', startsAt: '2026-03-06T01:30:00Z', status: 'finished' },
  { kind: 'qualifying', startsAt: '2026-03-07T05:00:00Z', status: 'finished' },
  { kind: 'race', startsAt: '2026-03-08T04:00:00Z', status: 'finished' },
]

export const sessionsChina: Session[] = [
  { kind: 'fp1', startsAt: '2026-03-13T03:30:00Z', status: 'finished' },
  { kind: 'qualifying', startsAt: '2026-03-14T07:00:00Z', status: 'finished' },
  { kind: 'race', startsAt: '2026-03-15T07:00:00Z', status: 'finished' },
]

export const sessionsQatar: Session[] = [
  { kind: 'qualifying', startsAt: '2026-11-28T18:00:00Z', status: 'finished' },
  { kind: 'race', startsAt: '2026-11-29T16:00:00Z', status: 'finished' },
]

export const sessionsAbuDhabi: Session[] = [
  { kind: 'qualifying', startsAt: '2026-12-05T14:00:00Z', status: 'finished' },
  { kind: 'race', startsAt: '2026-12-06T13:00:00Z', status: 'finished' },
]

export const sessionsMonaco: Session[] = [
  { kind: 'qualifying', startsAt: '2026-05-23T14:00:00Z', status: 'scheduled' },
  { kind: 'race', startsAt: '2026-05-24T13:00:00Z', status: 'scheduled' },
]

export const raceAustralia: Race = {
  season: 2026,
  round: 1,
  name: 'Australian Grand Prix',
  circuit: circuitAlbertPark,
  date: '2026-03-08',
  status: 'finished',
  sessions: sessionsAustralia,
  podium: [
    { position: 1, driverId: 'norris', name: 'Lando Norris', team: 'McLaren' },
    { position: 2, driverId: 'max_verstappen', name: 'Max Verstappen', team: 'Red Bull' },
    { position: 3, driverId: 'leclerc', name: 'Charles Leclerc', team: 'Ferrari' },
  ],
}

export const raceChina: Race = {
  season: 2026,
  round: 2,
  name: 'Chinese Grand Prix',
  circuit: circuitShanghai,
  date: '2026-03-15',
  status: 'finished',
  sessions: sessionsChina,
}

export const raceQatar: Race = {
  season: 2026,
  round: 22,
  name: 'Qatar Grand Prix',
  circuit: circuitLusail,
  date: '2026-11-29',
  status: 'finished',
  sessions: sessionsQatar,
}

export const raceAbuDhabi: Race = {
  season: 2026,
  round: 23,
  name: 'Abu Dhabi Grand Prix',
  circuit: circuitYasMarina,
  date: '2026-12-06',
  status: 'finished',
  sessions: sessionsAbuDhabi,
}

export const raceMonacoUpcoming: Race = {
  season: 2026,
  round: 8,
  name: 'Monaco Grand Prix',
  circuit: circuitMonaco,
  date: '2026-05-24',
  status: 'upcoming',
  sessions: sessionsMonaco,
}

/** API 默认返回的前两站（最后已完成分站 = 中国站 R2） */
export const racesFixture: Race[] = [raceAustralia, raceChina]

/** 赛历测试用：3 月 → 11 月 → 12 月，且全季已结束 */
export const calendarRacesFixture: Race[] = [
  raceAustralia,
  raceChina,
  raceQatar,
  raceAbuDhabi,
]

export const raceResultsFixture: Result[] = [
  {
    position: 1,
    driverId: 'norris',
    driverName: 'Lando Norris',
    constructorId: 'mclaren',
    team: 'McLaren',
    grid: 1,
    laps: 56,
    status: 'Finished',
    points: 25,
    fastestLap: true,
    timeMs: 5023456,
    bestLapMs: 93456,
  },
  {
    position: 2,
    driverId: 'max_verstappen',
    driverName: 'Max Verstappen',
    constructorId: 'red_bull',
    team: 'Red Bull',
    grid: 2,
    laps: 56,
    status: 'Finished',
    points: 18,
    fastestLap: false,
    timeMs: 5035801,
    bestLapMs: 94001,
  },
  {
    position: 3,
    driverId: 'leclerc',
    driverName: 'Charles Leclerc',
    constructorId: 'ferrari',
    team: 'Ferrari',
    grid: 3,
    laps: 55,
    status: 'Lapped',
    points: 15,
    fastestLap: false,
    timeMs: 5040000,
    bestLapMs: 94567,
  },
  {
    position: 4,
    driverId: 'antonelli',
    driverName: 'Kimi Antonelli',
    constructorId: 'mercedes',
    team: 'Mercedes',
    grid: 4,
    laps: 56,
    status: 'Finished',
    points: 12,
    fastestLap: false,
    timeMs: 5040000,
    bestLapMs: 95123,
  },
  {
    position: 5,
    driverId: 'stroll',
    driverName: 'Lance Stroll',
    constructorId: 'aston_martin',
    team: 'Aston Martin',
    grid: 10,
    laps: 40,
    status: 'Retired',
    points: 0,
    fastestLap: false,
  },
]

/** 缺失边界：无完赛时间、未知车手/车队映射（分享卡与表格缺值展示用） */
export const raceResultsMissingFixture: Result[] = [
  {
    position: 1,
    driverId: 'rookie',
    driverName: 'Rookie Driver',
    constructorId: 'rookie_team',
    team: 'Rookie Team',
    status: 'Finished',
    points: 25,
    fastestLap: false,
  },
]

export const qualifyingResultsFixture: Result[] = [
  {
    position: 1,
    driverId: 'norris',
    driverName: 'Lando Norris',
    constructorId: 'mclaren',
    team: 'McLaren',
    laps: 18,
    status: 'Finished',
    points: 0,
    fastestLap: false,
    q1Ms: 92100,
    q2Ms: 91200,
    q3Ms: 90345,
    bestLapMs: 90345,
  },
  {
    position: 2,
    driverId: 'max_verstappen',
    driverName: 'Max Verstappen',
    constructorId: 'red_bull',
    team: 'Red Bull',
    laps: 17,
    status: 'Finished',
    points: 0,
    fastestLap: false,
    q1Ms: 92500,
    q2Ms: 91600,
    q3Ms: 90777,
    bestLapMs: 90777,
  },
  {
    position: 3,
    driverId: 'leclerc',
    driverName: 'Charles Leclerc',
    constructorId: 'ferrari',
    team: 'Ferrari',
    laps: 16,
    status: 'Finished',
    points: 0,
    fastestLap: false,
    q1Ms: 93100,
    q2Ms: 92000,
    q3Ms: 91111,
    bestLapMs: 91111,
  },
]

export const practiceResultsFixture: Result[] = [
  {
    position: 1,
    driverId: 'norris',
    driverName: 'Lando Norris',
    constructorId: 'mclaren',
    team: 'McLaren',
    laps: 24,
    status: 'Finished',
    points: 0,
    fastestLap: false,
    bestLapMs: 95123,
  },
  {
    position: 2,
    driverId: 'max_verstappen',
    driverName: 'Max Verstappen',
    constructorId: 'red_bull',
    team: 'Red Bull',
    laps: 22,
    status: 'Finished',
    points: 0,
    fastestLap: false,
    bestLapMs: 95777,
  },
  {
    position: 3,
    driverId: 'leclerc',
    driverName: 'Charles Leclerc',
    constructorId: 'ferrari',
    team: 'Ferrari',
    laps: 23,
    status: 'Finished',
    points: 0,
    fastestLap: false,
    bestLapMs: 96000,
  },
]

export const driverStandingsFixture: DriverStanding[] = [
  { position: 1, driverId: 'norris', name: 'Lando Norris', constructorId: 'mclaren', team: 'McLaren', points: 442, wins: 7, podiums: 15 },
  { position: 2, driverId: 'max_verstappen', name: 'Max Verstappen', constructorId: 'red_bull', team: 'Red Bull', points: 401, wins: 6, podiums: 14 },
  { position: 3, driverId: 'piastri', name: 'Oscar Piastri', constructorId: 'mclaren', team: 'McLaren', points: 380, wins: 5, podiums: 12 },
  { position: 4, driverId: 'leclerc', name: 'Charles Leclerc', constructorId: 'ferrari', team: 'Ferrari', points: 350, wins: 2, podiums: 9 },
  { position: 5, driverId: 'russell', name: 'George Russell', constructorId: 'mercedes', team: 'Mercedes', points: 300, wins: 2, podiums: 8 },
  { position: 6, driverId: 'antonelli', name: 'Kimi Antonelli', constructorId: 'mercedes', team: 'Mercedes', points: 250, wins: 1, podiums: 5 },
  { position: 7, driverId: 'hamilton', name: 'Lewis Hamilton', constructorId: 'ferrari', team: 'Ferrari', points: 220, wins: 0, podiums: 4 },
]

export const driverStandings2025Fixture: DriverStanding[] = [
  { position: 1, driverId: 'max_verstappen', name: 'Max Verstappen', constructorId: 'red_bull', team: 'Red Bull', points: 437, wins: 8, podiums: 16 },
  { position: 2, driverId: 'norris', name: 'Lando Norris', constructorId: 'mclaren', team: 'McLaren', points: 423, wins: 7, podiums: 15 },
]

export const constructorStandingsFixture: ConstructorStanding[] = [
  { position: 1, teamId: 'mclaren', name: 'McLaren', points: 720, wins: 12, podiums: 27, nationality: 'British' },
  { position: 2, teamId: 'red_bull', name: 'Red Bull', points: 600, wins: 8, podiums: 22, nationality: 'Austrian' },
  { position: 3, teamId: 'ferrari', name: 'Ferrari', points: 500, wins: 4, podiums: 15, nationality: 'Italian' },
  { position: 4, teamId: 'mercedes', name: 'Mercedes', points: 480, wins: 3, podiums: 12, nationality: 'German' },
]

export const constructorStandings2025Fixture: ConstructorStanding[] = [
  { position: 1, teamId: 'red_bull', name: 'Red Bull', points: 800, wins: 14, podiums: 30, nationality: 'Austrian' },
  { position: 2, teamId: 'mclaren', name: 'McLaren', points: 700, wins: 10, podiums: 26, nationality: 'British' },
]

export const driversFixture: Driver[] = [
  { id: 'norris', code: 'NOR', firstName: 'Lando', lastName: 'Norris', number: 4, nationality: 'British', teamId: 'mclaren', team: 'McLaren', points: 442, position: 1 },
  { id: 'max_verstappen', code: 'VER', firstName: 'Max', lastName: 'Verstappen', number: 3, nationality: 'Dutch', teamId: 'red_bull', team: 'Red Bull', points: 401, position: 2 },
  { id: 'piastri', code: 'PIA', firstName: 'Oscar', lastName: 'Piastri', number: 81, nationality: 'Australian', teamId: 'mclaren', team: 'McLaren', points: 380, position: 3 },
  { id: 'leclerc', code: 'LEC', firstName: 'Charles', lastName: 'Leclerc', number: 16, nationality: 'Monegasque', teamId: 'ferrari', team: 'Ferrari', points: 350, position: 4 },
  { id: 'russell', code: 'RUS', firstName: 'George', lastName: 'Russell', number: 63, nationality: 'British', teamId: 'mercedes', team: 'Mercedes', points: 300, position: 5 },
  { id: 'antonelli', code: 'ANT', firstName: 'Kimi', lastName: 'Antonelli', number: 12, nationality: 'Italian', teamId: 'mercedes', team: 'Mercedes', points: 250, position: 6 },
  { id: 'hamilton', code: 'HAM', firstName: 'Lewis', lastName: 'Hamilton', number: 44, nationality: 'British', teamId: 'ferrari', team: 'Ferrari', points: 220, position: 7 },
]

export const constructorsFixture: Constructor[] = [
  { id: 'mclaren', name: 'McLaren', nationality: 'British', points: 720, position: 1 },
  { id: 'red_bull', name: 'Red Bull', nationality: 'Austrian', points: 600, position: 2 },
  { id: 'ferrari', name: 'Ferrari', nationality: 'Italian', points: 500, position: 3 },
  { id: 'mercedes', name: 'Mercedes', nationality: 'German', points: 480, position: 4 },
]

export const compareRoundsFixture: CompareResponse['rounds'] = [
  { round: 1, name: 'Australian Grand Prix', date: '2026-03-08' },
  { round: 2, name: 'Chinese Grand Prix', date: '2026-03-15' },
  { round: 3, name: 'Japanese Grand Prix', date: '2026-03-29' },
  { round: 4, name: 'Bahrain Grand Prix', date: '2026-04-12' },
  { round: 5, name: 'Saudi Arabian Grand Prix', date: '2026-04-19' },
]

const norrisCompareSide: CompareSide = {
  id: 'norris',
  name: 'Lando Norris',
  teamId: 'mclaren',
  teamName: 'McLaren',
  code: 'NOR',
  number: 4,
  nationality: 'British',
  position: 1,
  points: 442,
  wins: 7,
  podiums: 15,
  poles: 6,
  fastestLaps: 5,
  avgGrid: 2.1,
  avgFinish: 1.8,
  dnfs: 1,
  sampleRaces: 23,
  recent: [
    { round: 1, points: 25, participated: true },
    { round: 2, points: 25, participated: true },
    { round: 3, points: 18, participated: true },
    { round: 4, points: 0, participated: false },
    { round: 5, points: 12, participated: true },
  ],
}

const maxCompareSide: CompareSide = {
  id: 'max_verstappen',
  name: 'Max Verstappen',
  teamId: 'red_bull',
  teamName: 'Red Bull',
  code: 'VER',
  number: 3,
  nationality: 'Dutch',
  position: 2,
  points: 401,
  wins: 6,
  podiums: 14,
  poles: 4,
  // 故意留空若干指标，验证缺失值显示 “—”
  fastestLaps: null,
  avgGrid: 2.8,
  avgFinish: 2.2,
  dnfs: null,
  sampleRaces: 23,
  recent: [
    { round: 1, points: 18, participated: true },
    { round: 2, points: 25, participated: true },
    { round: 3, points: 25, participated: true },
    { round: 4, points: 0, participated: false },
    { round: 5, points: 10, participated: true },
  ],
}

export const compareDriversFixture: CompareResponse = {
  season: 2026,
  type: 'drivers',
  rounds: compareRoundsFixture,
  a: norrisCompareSide,
  b: maxCompareSide,
}

export const compareDriversReversedFixture: CompareResponse = {
  ...compareDriversFixture,
  a: maxCompareSide,
  b: norrisCompareSide,
}

const mclarenCompareSide: CompareSide = {
  id: 'mclaren',
  name: 'McLaren',
  teamName: 'McLaren',
  code: 'MCL',
  nationality: 'British',
  position: 1,
  points: 720,
  wins: 12,
  podiums: 27,
  avgFinish: 2.5,
  dnfs: 2,
  sampleRaces: 23,
  recent: [
    { round: 1, points: 30, participated: true },
    { round: 2, points: 27, participated: true },
    { round: 3, points: 22, participated: true },
    { round: 4, points: 0, participated: false },
    { round: 5, points: 18, participated: true },
  ],
}

const redBullCompareSide: CompareSide = {
  id: 'red_bull',
  name: 'Red Bull',
  teamName: 'Red Bull',
  code: 'RBR',
  nationality: 'Austrian',
  position: 2,
  points: 600,
  wins: 8,
  podiums: 22,
  avgFinish: 2.9,
  dnfs: 3,
  sampleRaces: 23,
  recent: [
    { round: 1, points: 18, participated: true },
    { round: 2, points: 25, participated: true },
    { round: 3, points: 25, participated: true },
    { round: 4, points: 15, participated: true },
    { round: 5, points: 10, participated: true },
  ],
}

export const compareTeamsFixture: CompareResponse = {
  season: 2026,
  type: 'teams',
  rounds: compareRoundsFixture,
  a: mclarenCompareSide,
  b: redBullCompareSide,
}

export const compareTeamsReversedFixture: CompareResponse = {
  ...compareTeamsFixture,
  a: redBullCompareSide,
  b: mclarenCompareSide,
}
