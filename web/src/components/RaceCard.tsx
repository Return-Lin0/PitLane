import { Link } from 'react-router-dom'
import { formatLocalDay, zhCircuit, zhCountry, zhDriverName, zhRaceName } from '../lib/format'
import type { Race } from '../lib/types'
import { StatusBadge } from './StatusBadge'

export function RaceCard({ race }: { race: Race }) {
  const winner = race.podium?.find((p) => p.position === 1)

  return (
    <Link
      to={`/races/${race.season}/${race.round}`}
      className="card block transition hover:border-f1-red/60 hover:shadow"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="text-xs font-medium text-zinc-500">Round {race.round}</div>
        <StatusBadge status={race.status} />
      </div>
      <div className="mt-1 text-base font-semibold">{zhRaceName(race.name)}</div>
      <div className="mt-1 text-sm text-zinc-600">
        {zhCircuit(race.circuit.name)} · {race.circuit.locality}
        {race.circuit.country ? `, ${zhCountry(race.circuit.country)}` : ''}
      </div>
      <div className="mt-2 flex items-center justify-between text-sm text-zinc-500">
        <span>{formatLocalDay(race.date + 'T00:00:00Z')} 开赛</span>
        {winner && <span className="text-zinc-700">冠军：{zhDriverName(winner.driverId, winner.name)}</span>}
      </div>
    </Link>
  )
}
