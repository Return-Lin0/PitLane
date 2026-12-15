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
  const name = zhDriverName(d.id, `${d.firstName} ${d.lastName}`)

  return (
    <div>
      <div className="kicker">
        DRIVER · {d.code ? `${d.code} · ` : ''}车手档案
      </div>
      <div className="panel mt-4">
        <div className="flex items-center gap-4">
          <Headshot id={d.id} name={name} size={96} />
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="page-title">{name}</h1>
            <StarButton kind="drivers" id={d.id} label={name} />
          </div>
        </div>
        <dl className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <dt className="kicker">号码</dt>
            <dd className="mt-1 font-mono text-lg font-semibold">{d.number ?? '—'}</dd>
          </div>
          <div>
            <dt className="kicker">国籍</dt>
            <dd className="mt-1 font-medium">{zhNationality(d.nationality)}</dd>
          </div>
          <div>
            <dt className="kicker">车队</dt>
            <dd className="mt-1 font-medium">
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
            <dt className="kicker">当前积分</dt>
            <dd className="mt-1 font-mono text-lg font-semibold">{d.points}</dd>
          </div>
        </dl>
      </div>
    </div>
  )
}
