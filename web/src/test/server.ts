import { setupServer } from 'msw/node'
import { defaultHandlers } from './handlers'

/** 所有测试共用同一个 MSW server；单个测试可用 server.use() 覆盖精确的 handler。 */
export const server = setupServer(...defaultHandlers)
