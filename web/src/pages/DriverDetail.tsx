import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { ErrorBox, Loading } from '../components/Feedback'
import { Headshot } from '../components/Identity'
import { StarButton } from '../components/StarButton'
import { api } from '../lib/api'
import { zhDriverName, zhNationality, zhTeam } from '../lib/format'

export function DriverDetail() {
  const { id = '' } = useParams()

  const driver = useQuery({
    queryKey: ['driver', id],
    queryFn: () => api.driver(id),
    enabled: id !== '',
  })

  if (driver.isLoading) return <Loading />
  if (driver.error) return <ErrorBox error={driver.error} onRetry={() => driver.refetch()} />
  if (!driver.data) return null

  const d = driver.data

  return (
    <div className="space-y-6">
      <div className="card">
        <div className="flex items-center gap-4">
          <Headshot id={d.id} name={zhDriverName(d.id, `${d.firstName} ${d.lastName}`)} size={96} />
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="text-2xl font-bold">{zhDriverName(d.id, `${d.firstName} ${d.lastName}`)}</h1>
            {d.code && <span className="text-sm text-muted">{d.code}</span>}
            <StarButton
              kind="drivers"
              id={d.id}
              label={zhDriverName(d.id, `${d.firstName} ${d.lastName}`)}
            />
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-muted">号码</dt>
            <dd className="font-medium">{d.number ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-muted">国籍</dt>
            <dd className="font-medium">{zhNationality(d.nationality)}</dd>
          </div>
          <div>
            <dt className="text-muted">车队</dt>
            <dd className="font-medium">
              {d.teamId ? (
                <Link to={`/teams/${d.teamId}`} className="hover:text-f1-red">
                  {zhTeam(d.team)}
                </Link>
              ) : (
                '—'
              )}
            </dd>
          </div>
          <div>
            <dt className="text-muted">当前积分</dt>
            <dd className="font-medium">{d.points}</dd>
          </div>
        </dl>
      </div>
    </div>
  )
}
