import { describe, expect, it } from 'vitest'
import { parseProductCsv, toCsv } from './csv'

describe('csv', () => {
  it('escapes cells', () => { expect(toCsv([['a,b', 'c"d']])).toContain('"a,b","c""d"') })
  it('parses and validates product rows', () => {
    const { rows, errors } = parseProductCsv('name,sku,category,price,stock,status\nWidget,W-1,Widgets,10,5,active\nBad,,Widgets,-1,2,active\n')
    expect(rows).toHaveLength(1)
    expect(errors.length).toBeGreaterThan(0)
  })
})
