import { expect, test } from 'vitest'
import { getInitial } from './initial'

test('берёт первую букву имени после удаления пробелов по краям и переводит её в верхний регистр', () => {
  expect(getInitial(' мария ')).toBe('М')
})

test('отдаёт предпочтение переданному инициалу вместо имени и переводит его в верхний регистр', () => {
  expect(getInitial('Команда Fanera', 'f')).toBe('F')
})

test('сохраняет эмодзи целиком, не разделяя его суррогатную пару', () => {
  expect(getInitial('😀 команда')).toBe('😀')
})

test('возвращает ? если и переданный инициал, и имя пустые', () => {
  expect(getInitial('   ')).toBe('?')
  expect(getInitial('', '  ')).toBe('?')
})
