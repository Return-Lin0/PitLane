// Package store 定义数据访问接口与两种实现：PostgreSQL 与内存示例。
package store

import (
	"context"

	"formula1/api/internal/model"
)

// Store 是只读数据访问接口，方便替换实现与测试。
type Store interface {
	Seasons(ctx context.Context) ([]int, error)
	Races(ctx context.Context, year int) ([]model.Race, error)
	Race(ctx context.Context, year, round int) (model.Race, error)
	Results(ctx context.Context, year, round int, session string) ([]model.Result, error)
	DriverStandings(ctx context.Context, year int) ([]model.DriverStanding, error)
	ConstructorStandings(ctx context.Context, year int) ([]model.ConstructorStanding, error)
	Drivers(ctx context.Context, year int) ([]model.Driver, error)
	Driver(ctx context.Context, id string) (model.Driver, error)
	Constructors(ctx context.Context, year int) ([]model.Constructor, error)
	Constructor(ctx context.Context, id string) (model.Constructor, error)
}

// ErrNotFound 用于处理器将缺数据映射为 404。
var ErrNotFound = errNotFound{}

type errNotFound struct{}

func (errNotFound) Error() string { return "not found" }
