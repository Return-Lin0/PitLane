package ingest

import "context"

// InsertSyncLog 在同步开始时插入一行记录，返回日志 id。
func (ing *Ingester) InsertSyncLog(ctx context.Context, season int, source string) (int64, error) {
	var id int64
	err := ing.pool.QueryRow(ctx,
		`INSERT INTO sync_log (season, source) VALUES ($1, $2) RETURNING id`,
		season, source).Scan(&id)
	return id, err
}

// FinishSyncLog 在同步结束时回填完成时间、写入行数与错误信息（空字符串表示成功）。
func (ing *Ingester) FinishSyncLog(ctx context.Context, id int64, rowsWritten int, errMsg string) error {
	var errPtr *string
	if errMsg != "" {
		errPtr = &errMsg
	}
	_, err := ing.pool.Exec(ctx,
		`UPDATE sync_log SET finished_at = now(), rows_written = $2, error = $3 WHERE id = $1`,
		id, rowsWritten, errPtr)
	return err
}
