import { useQuery } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { ErrorBox, Loading } from '../components/Feedback'
import { TeamBadge } from '../components/Identity'
import { StarButton } from '../components/StarButton'
import { api } from '../lib/api'
import { zhNationality, zhTeam } from '../lib/format'

export function TeamDetail() {
  const { id = '' } = useParams()

  const team = useQuery({
    queryKey: ['constructor', id],
    queryFn: () => api.constructor(id),
    enabled: id !== '',
  })

  if (team.isLoading) return <Loading />
  if (team.error) return <ErrorBox error={team.error} onRetry={() => team.refetch()} />
  if (!team.data) return null

  const t = team.data

  return (
    <div>
      <div className="kicker">TEAM · 车队档案</div>
      <div className="panel mt-4">
        <div className="flex items-center gap-4">
          <TeamBadge id={t.id} name={zhTeam(t.name)} size={64} />
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h1 className="page-title">{zhTeam(t.name)}</h1>
            <StarButton kind="teams" id={t.id} label={zhTeam(t.name)} />
          </div>
        </div>
        <dl className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
          <div>
            <dt className="kicker">国籍</dt>
            <dd className="mt-1 font-medium">{zhNationality(t.nationality)}</dd>
          </div>
          <div>
            <dt className="kicker">当前积分</dt>
            <dd className="mt-1 font-mono text-lg font-semibold">{t.points}</dd>
          </div>
          <div>
            <dt className="kicker">当前名次</dt>
            <dd className="mt-1 font-mono text-lg font-semibold">
              {t.position > 0 ? t.position : '—'}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  )
}
