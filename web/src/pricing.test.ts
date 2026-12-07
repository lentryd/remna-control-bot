import { describe, expect, test } from 'bun:test'

import { balanceAfter, daysBetween, monthsCovered, newSavings, roundPerMonth } from './pricing'

const me = { balance: 350, balance_referral: 50 }

describe('balanceAfter', () => {
    test('what stays on the balance after paying', () => {
        expect(balanceAfter(me, 300, 300)).toEqual({ rest: 50, heldReferral: 0 })
    })
    test('referral money held back when it would not cover the whole price', () => {
        expect(balanceAfter(me, 3200, 300)).toEqual({ rest: 50, heldReferral: 50 })
    })
    test('everything spent', () => {
        expect(balanceAfter(me, 3200, 350)).toEqual({ rest: 0, heldReferral: 0 })
    })
    test('no balance', () => {
        expect(balanceAfter({ balance: 0, balance_referral: 0 }, 300, 0)).toEqual({ rest: 0, heldReferral: 0 })
    })
})

describe('newSavings', () => {
    test('a saving is shown only on the shortest term that reaches it', () => {
        expect(newSavings([0, 11, 11, 11])).toEqual([0, 11, 0, 0])
        expect(newSavings([0, 10, 10, 17])).toEqual([0, 10, 0, 17])
    })
})

describe('roundPerMonth', () => {
    test('whole units', () => {
        expect(roundPerMonth(800, 3, 0)).toBe(267)
        expect(roundPerMonth(6000, 12, 0)).toBe(500)
    })
})

describe('monthsCovered', () => {
    test('whole months of renewals the balance pays for', () => {
        expect(monthsCovered(350, 300)).toBe(1)
        expect(monthsCovered(900, 300)).toBe(3)
        expect(monthsCovered(100, 300)).toBe(0)
        expect(monthsCovered(100, 0)).toBe(0)
    })
})

describe('daysBetween', () => {
    test('whole days from one date to a later one', () => {
        expect(daysBetween('2026-12-25T00:00:00Z', '2026-12-30T00:00:00Z')).toBe(5)
        expect(daysBetween('2026-12-30T00:00:00Z', '2026-12-25T00:00:00Z')).toBe(0)
        expect(daysBetween(null, '2026-12-30T00:00:00Z')).toBe(0)
    })
})

describe('daysBetween as an add-on gap', () => {
    test('same day, later hour, is no gap', () => {
        expect(daysBetween('2026-12-20T10:00:00Z', '2026-12-20T18:00:00Z')).toBe(0)
    })
})
