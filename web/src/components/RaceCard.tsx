import { Link } from 'react-router-dom'
import { formatLocalDay, zhCircuit, zhCountry, zhDriverName, zhRaceName } from '../lib/format'
import type { Race } from '../lib/types'
import { StatusBadge } from './StatusBadge'

export function RaceCard({ race }: { race: Race }) {
  const winner = race.podium?.find((p) => p.position === 1)

  return (
    <Link
      to={`/races/${race.season}/${race.round}`}
      className="card block transition-colors hover:border-line2"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="kicker">ROUND {String(race.round).padStart(2, '0')}</div>
        <StatusBadge status={race.status} />
      </div>
      <div className="mt-2 text-[16px] font-semibold leading-snug">{zhRaceName(race.name)}</div>
      <div className="mt-1.5 text-[13px] text-muted">
        {zhCircuit(race.circuit.name)} · {race.circuit.locality}
        {race.circuit.country ? `, ${zhCountry(race.circuit.country)}` : ''}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 font-mono text-[12px] text-muted">
        <span>{formatLocalDay(race.date + 'T00:00:00Z')} 开赛</span>
        {winner && <span>冠军：{zhDriverName(winner.driverId, winner.name)}</span>}
      </div>
    </Link>
  )
}
