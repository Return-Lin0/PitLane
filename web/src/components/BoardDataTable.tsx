import type { ReactNode, RefObject } from 'react'
import { Empty } from './Feedback'

export interface BoardColumn<T> {
  id: string
  label: string
  align?: 'left' | 'right'
  sticky?: boolean
  sortable?: boolean
  sortInitial?: 'asc' | 'desc'
  headerClassName?: string
  cellClassName?: string
  render: (row: T) => ReactNode
}

export interface BoardSort {
  id: string
  dir: 'asc' | 'desc'
}

interface BoardDataTableProps<T> {
  columns: BoardColumn<T>[]
  rows: T[]
  rowKey: (row: T) => string
  rowAttrs?: (row: T) => { 'data-flip-id'?: string }
  query: string
  onQueryChange: (q: string) => void
  placeholder: string
  sort: BoardSort | null
  onSort: (id: string, initialDir: 'asc' | 'desc') => void
  onReset: () => void
  filteredCount: number
  totalCount: number
  emptyText: string
  tableRef?: RefObject<HTMLTableElement | null>
  tableClassName?: string
  ariaLabel: string
}

export function BoardDataTable<T>({
  columns,
  rows,
  rowKey,
  rowAttrs,
  query,
  onQueryChange,
  placeholder,
  sort,
  onSort,
  onReset,
  filteredCount,
  totalCount,
  emptyText,
  tableRef,
  tableClassName,
  ariaLabel,
}: BoardDataTableProps<T>) {
  const hasState = query.trim() !== '' || sort !== null
  const filtered = query.trim() !== ''

  return (
    <div>
      <div className="bd-toolbar">
        <input
          type="search"
          className="bd-search"
          aria-label={placeholder}
          placeholder={placeholder}
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
        />
        {filtered && (
          <button type="button" className="chip" onClick={() => onQueryChange('')}>
            清除筛选
          </button>
        )}
        <span className="bd-count" aria-live="polite">
          显示 {filteredCount} / {totalCount}
        </span>
        {hasState && (
          <button type="button" className="chip" onClick={onReset}>
            恢复默认
          </button>
        )}
      </div>

      {rows.length === 0 ? (
        <Empty text={emptyText} />
      ) : (
        <div className="table-wrap">
          <table ref={tableRef} className={tableClassName ?? 'tbl min-w-[560px]'} aria-label={ariaLabel}>
            <thead>
              <tr>
                {columns.map((c) => {
                  const active = sort?.id === c.id
                  const ariaSort = c.sortable
                    ? active
                      ? sort!.dir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                    : undefined
                  return (
                    <th
                      key={c.id}
                      className={`th ${c.align === 'right' ? 'text-right' : ''} ${
                        c.sticky ? 'sticky left-0 z-20 bg-surface' : ''
                      } ${c.headerClassName ?? ''}`}
                      aria-sort={ariaSort}
                    >
                      {c.sortable ? (
                        <button
                          type="button"
                          className={`bd-sort ${active ? 'on' : ''}`}
                          aria-label={`按${c.label}排序`}
                          onClick={() => onSort(c.id, c.sortInitial ?? 'asc')}
                        >
                          <span>{c.label}</span>
                          <span className={`bd-sort-ind ${active ? 'on' : ''}`} aria-hidden="true">
                            {active ? (sort!.dir === 'asc' ? '↑' : '↓') : '—'}
                          </span>
                        </button>
                      ) : (
                        c.label
                      )}
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={rowKey(row)} {...(rowAttrs ? rowAttrs(row) : {})}>
                  {columns.map((c) => (
                    <td
                      key={c.id}
                      className={`td ${c.align === 'right' ? 'text-right' : ''} ${
                        c.sticky ? 'sticky left-0 z-10 bg-surface' : ''
                      } ${c.cellClassName ?? ''}`}
                    >
                      {c.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
