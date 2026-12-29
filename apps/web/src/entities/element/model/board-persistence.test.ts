import { expect, test } from 'vitest'
import { getBoardDatabaseName } from './board-persistence'

test('изолирует локальные базы по пользователю и доске', () => {
  const name = getBoardDatabaseName('user-a', 'board-1')

  expect(name).toContain('user-a')
  expect(name).toContain('board-1')
  expect(name).not.toBe(getBoardDatabaseName('user-b', 'board-1'))
  expect(name).not.toBe(getBoardDatabaseName('user-a', 'board-2'))
})
