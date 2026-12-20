const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? '/api'

interface Envelope<T> {
  data: T
  meta: { updatedAt: string }
}

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}/v1${path}`)
  if (!res.ok) {
    let message = `请求失败（${res.status}）`
    try {
      const body = (await res.json()) as { error?: { message?: string } }
      if (body.error?.message) message = body.error.message
    } catch {
      // 非 JSON 错误体，保留状态码信息
    }
    throw new Error(message)
  }
  const body = (await res.json()) as Envelope<T>
  return body.data
}

export const api = {
  meta: () => get<{ updatedAt: string }>('/meta'),
  seasons: () => get<number[]>('/seasons'),
  races: (year: number) => get<import('./types').Race[]>(`/seasons/${year}/races`),
  race: (year: number, round: number) => get<import('./types').Race>(`/races/${year}/${round}`),
  results: (year: number, round: number, session = 'race') =>
    get<import('./types').Result[]>(`/races/${year}/${round}/results?session=${session}`),
  driverStandings: (year: number) =>
    get<import('./types').DriverStanding[]>(`/standings/drivers?season=${year}`),
  constructorStandings: (year: number) =>
    get<import('./types').ConstructorStanding[]>(`/standings/constructors?season=${year}`),
  drivers: (year: number) => get<import('./types').Driver[]>(`/drivers?season=${year}`),
  driver: (id: string) => get<import('./types').Driver>(`/drivers/${id}`),
  constructors: (year: number) =>
    get<import('./types').Constructor[]>(`/constructors?season=${year}`),
  constructor: (id: string) => get<import('./types').Constructor>(`/constructors/${id}`),
  circuitHistory: (id: string) =>
    get<import('./types').CircuitHistoryEntry[]>(`/circuits/${id}/history`),
  compareDrivers: (year: number, a: string, b: string) =>
    get<import('./types').CompareResponse>(
      `/compare/drivers?season=${year}&a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`,
    ),
  compareTeams: (year: number, a: string, b: string) =>
    get<import('./types').CompareResponse>(
      `/compare/teams?season=${year}&a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`,
    ),
}
