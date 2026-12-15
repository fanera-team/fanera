import type { Element } from '@fanera/contracts'

// Порядок элементов доски: z — дробный индекс. Это строка, которую можно вставить между
// двумя соседними, поэтому вставка не требует перенумеровывать остальные элементы.
//
// Ключ — дробь в системе счисления с основанием 62: символы идут в порядке ASCII
// («0-9», «A-Z», «a-z»), значение ключа = 0.d1d2… Разряды сравниваются слева направо:
// хвост после k-го разряда (61/62^(k+1) + 61/62^(k+2) + … = 1/62^k) всегда меньше веса
// самого k-го разряда, поэтому решает первый различающийся разряд — а значит числовой
// порядок ключей совпадает с лексикографическим: сортировка элементов по z — обычная
// сортировка строк.
//
// Чтобы это оставалось верным, у ключа каноническая форма: хвостовые нули отбрасываются
// (см. generateKeyBetween). Иначе «1» и «10» означали бы одно и то же число, но
// сортировались бы по-разному.

const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
const BASE = BigInt(DIGITS.length)

// Стартовый ключ для пустой доски: значение 1/62. Инвариант: значение ключа строго больше
// нуля — для нулевого ключа не нашлось бы ключа «ниже», а вставка перед первым элементом
// должна быть возможна. «1» не наименьший из возможных ключей: вставка перед ним даёт «0V».
const SMALLEST_KEY = '1'

// Страховка от бесконечного цикла: длина растёт, но место между соседями может не появиться
// никогда — например, для нулевого ключа («0» значение 0, а «ниже нуля» нет).
const MAX_KEY_LENGTH = 64

export type LayerMove = 'back' | 'backward' | 'forward' | 'front'

export function compareByZ(first: Element, second: Element): number {
  return first.z < second.z ? -1 : first.z > second.z ? 1 : 0
}

export function getLayerDestination(move: LayerMove, index: number, last: number): number {
  switch (move) {
    case 'back':
      return 0
    case 'backward':
      return Math.max(0, index - 1)
    case 'forward':
      return Math.min(last, index + 1)
    case 'front':
      return last
  }
}

// Значение ключа как целое число, приведённое к общей длине length: цифры ключа считаются
// разрядами дроби, недостающие разряды дописываются нулями справа (значащие ведущие нули
// сохраняются). Ключ «1» при length=2 — это 62.
function keyToInteger(key: string, length: number): bigint {
  let value = 0n

  for (const char of key) {
    const digit = DIGITS.indexOf(char)
    if (digit < 0) throw new Error(`Недопустимый символ в ключе порядка: ${char}`)
    value = value * BASE + BigInt(digit)
  }

  return value * BASE ** BigInt(length - key.length)
}

// Обратное преобразование: целое число → ключ из ровно length цифр.
function integerToKey(value: bigint, length: number): string {
  let rest = value
  let key = ''

  for (let index = 0; index < length; index += 1) {
    key = DIGITS[Number(rest % BASE)] + key
    rest /= BASE
  }

  return key
}

/**
 * Ключ строго между двумя ключами: между a и b, больше a, если b не задан.
 * a может быть null — тогда ключ вставляется в начало.
 *
 * a и b должны быть соседями по порядку. Между любыми двумя ключами «серединный» ключ
 * один, поэтому если между a и b уже лежит чужой элемент, новый получит тот же z.
 */
export function generateKeyBetween(a: string | null, b: string | null): string {
  if (a === null && b === null) return SMALLEST_KEY

  let length = Math.max(a?.length ?? 0, b?.length ?? 0, 1)

  for (;;) {
    const lower = a === null ? 0n : keyToInteger(a, length)
    const upper = b === null ? BASE ** BigInt(length) : keyToInteger(b, length)

    if (upper - lower >= 2n) {
      const middle = lower + (upper - lower) / 2n
      // Хвостовые нули отбрасываем: значение ключа от этого не меняется, а форма становится
      // каноничной — одна и та же величина всегда записывается одной строкой.
      return integerToKey(middle, length).replace(/0+$/, '')
    }

    // Между соседями нет целого числа: добавляем разряд и пробуем снова. Ключ растёт
    // в длину, а не в «шаг» — поэтому вставка не сдвигает остальные элементы.
    length += 1
    if (length > MAX_KEY_LENGTH) {
      throw new Error('Не удалось найти ключ между элементами: слишком близкие значения')
    }
  }
}

/**
 * Ключ больше заданного: последний разряд увеличивается, а если он максимальный —
 * дописывается единица.
 *
 * Это не ближайший ключ сверху, а просто заведомо больший: между текущим и результатом
 * могут жить другие ключи (между «1» и «2» — «1V»). Для «положить сверх» это и нужно.
 */
export function nextKey(current: string): string {
  const lastChar = current[current.length - 1]
  const lastDigit = DIGITS.indexOf(lastChar)

  // Символ вне DIGITS: ключ неканонический, его значение по системе счисления неизвестно.
  // Увеличить такой разряд нельзя — индекс символа в DIGITS равен -1, и результат оказался
  // бы меньше исходного («_» → «0»), то есть новая фигура легла бы под существующую.
  // Поэтому разряд не трогаем, а дописываем единицу: такой ключ всегда больше исходного.
  if (lastDigit < 0) {
    return current + '1'
  }

  if (lastDigit < DIGITS.length - 1) {
    return current.slice(0, -1) + DIGITS[lastDigit + 1]
  }

  return current + '1'
}

/** Наибольший ключ среди элементов — тот, что рисуется последним и лежит сверху. */
export function getMaxZ(elements: Element[]): string | null {
  return elements.reduce<string | null>(
    (max, element) => (max === null || element.z > max ? element.z : max),
    null,
  )
}

/** Ключ для нового элемента поверх остальных. */
export function nextZKey(elements: Element[]): string {
  return nextZKeyFrom(getMaxZ(elements))
}

/** Ключ для нового элемента, если известен только текущий максимум. */
export function nextZKeyFrom(max: string | null): string {
  return max === null ? generateKeyBetween(null, null) : nextKey(max)
}
