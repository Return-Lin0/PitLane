import { beforeEach, describe, expect, it, vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import { CalendarExport } from './CalendarExport'
import { calendarRacesFixture } from '../test/fixtures'
import { mockReducedMotion, renderWithProviders } from '../test/test-utils'

describe('CalendarExport 日历导出预览', () => {
  beforeEach(() => {
    mockReducedMotion(true)
  })

  it('从菜单打开预览弹层，点击「取消」后焦点回到「导出日历」按钮', async () => {
    const user = userEvent.setup()
    const { findByRole, queryByRole, getByRole } = renderWithProviders(
      <CalendarExport season={2026} races={calendarRacesFixture} />,
    )

    const trigger = getByRole('button', { name: '导出日历' })
    await user.click(trigger)

    const seasonItem = await findByRole('menuitem', { name: /全季/ })
    await user.click(seasonItem)

    const dialog = await findByRole('dialog')
    expect(dialog).toHaveAttribute('aria-modal', 'true')

    // 打开后自动聚焦到关闭按钮
    await vi.waitFor(() => expect(getByRole('button', { name: '关闭' })).toHaveFocus())

    await user.click(getByRole('button', { name: '取消' }))
    await vi.waitFor(() => expect(queryByRole('dialog')).toBeNull())

    // 预览由菜单项打开，菜单已卸载；关闭弹层后焦点必须回到触发按钮而不是 body
    expect(trigger).toHaveFocus()
  })
})
