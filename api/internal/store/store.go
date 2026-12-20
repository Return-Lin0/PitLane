// Package store 定义数据访问接口与两种实现：PostgreSQL 与内存示例。
package store

import (
	"context"
	"time"

	"formula1/api/internal/model"
)

// Store 是只读数据访问接口，方便替换实现与测试。
type Store interface {
	Seasons(ctx context.Context) ([]int, error)
	Races(ctx context.Context, year int) ([]model.Race, error)
	Race(ctx context.Context, year, round int) (model.Race, error)
	Results(ctx context.Context, year, round int, session string) ([]model.Result, error)
	// SeasonResults 返回某赛季某类节次的全部成绩（带分站轮次），供赛季级聚合使用。
	SeasonResults(ctx context.Context, year int, session string) ([]model.SeasonResult, error)
	DriverStandings(ctx context.Context, year int) ([]model.DriverStanding, error)
	ConstructorStandings(ctx context.Context, year int) ([]model.ConstructorStanding, error)
	Drivers(ctx context.Context, year int) ([]model.Driver, error)
	Driver(ctx context.Context, id string) (model.Driver, error)
	Constructors(ctx context.Context, year int) ([]model.Constructor, error)
	Constructor(ctx context.Context, id string) (model.Constructor, error)
	// CircuitHistory 返回赛道历届分站记录，按赛季倒序；没有记录时返回空切片。
	CircuitHistory(ctx context.Context, circuitID string) ([]model.CircuitHistoryEntry, error)
	// SeasonRaceCount 返回某赛季已入库的分站数，用于判断是否已导入赛历。
	SeasonRaceCount(ctx context.Context, season int) (int, error)

	// LastSyncAt 返回最近一次成功同步的完成时间；ok=false 表示还没有同步记录。
	LastSyncAt(ctx context.Context) (at time.Time, ok bool, err error)
}

// ErrNotFound 用于处理器将缺数据映射为 404。
var ErrNotFound = errNotFound{}

type errNotFound struct{}

func (errNotFound) Error() string { return "not found" }
