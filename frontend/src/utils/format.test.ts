import { describe, expect, it } from 'vitest'
import { money, number } from './format'
import { dictionaries } from '../i18n'
describe('format and i18n', () => { it('formats values', () => { expect(money(1290, 'en')).toBe('$1,290'); expect(number(1200, 'en')).toBe('1,200') }); it('matches keys', () => { expect(Object.keys(dictionaries.fa).sort()).toEqual(Object.keys(dictionaries.en).sort()) }) })
