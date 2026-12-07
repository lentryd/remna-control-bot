import { describe, expect, test } from 'bun:test'

import type { Subscription, Tariff } from './types'
import { catalog, changeOptions } from './upgrade'

const tf = (id: number, kind: 'base' | 'addon', name = `T${id}`) => ({ id, kind, name }) as Tariff
const sub = (tariff_id: number | null, tariff = '') => ({ tariff_id, tariff }) as Subscription

describe('changeOptions', () => {
    test('lists base tariffs and marks the current one', () => {
        const got = changeOptions([tf(1, 'base'), tf(2, 'base'), tf(3, 'addon')], sub(1))
        expect(got.map((o) => [o.tariff.id, o.current])).toEqual([[1, true], [2, false]])
    })
    test('matches the current tariff by name when the id is unknown', () => {
        const got = changeOptions([tf(1, 'base', 'A'), tf(2, 'base', 'B')], sub(null, 'B'))
        expect(got.find((o) => o.current)?.tariff.id).toBe(2)
    })
    test('only the current tariff means nothing to change to', () => {
        expect(changeOptions([tf(1, 'base')], sub(1)).some((o) => !o.current)).toBe(false)
    })
})

describe('catalog', () => {
    const all = [tf(1, 'base'), tf(2, 'addon'), tf(3, 'base')]
    test('everything, base first', () => {
        expect(catalog(all, false)).toEqual({ base: [all[0], all[2]], addons: [all[1]] })
    })
    test('add-ons only', () => {
        expect(catalog(all, true)).toEqual({ base: [], addons: [all[1]] })
    })
})
