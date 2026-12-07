// pricing.ts — what a term of a tariff costs, as the server prices it
// (keep in sync with internal/orders/pricing.go).
import type { Period, Tariff } from './types'

const kop = (v: number) => Math.round(v * 100)

export const termCost = (monthly: number, periods: Period[], months: number, days: number) => {
    if (days > 0) {
        const exact = periods.find((p) => p.months === months && p.days === days)
        if (exact) return exact.price
    }
    const m = kop(monthly)
    const best = [0]
    for (let i = 1; i <= months; i++) {
        best[i] = best[i - 1] + m
        for (const p of periods) {
            if (p.days === 0 && p.months > 0 && p.months <= i) best[i] = Math.min(best[i], best[i - p.months] + kop(p.price))
        }
    }
    return (best[months] + Math.round((m * days) / 30)) / 100
}

// the price of the same term paid month by month
export const regularCost = (monthly: number, months: number, days: number) => monthly * (months + days / 30)

// saving of a price against the regular one, in whole percent
export const savingPct = (regular: number, price: number) => (regular > 0 ? Math.max(0, Math.round((1 - price / regular) * 100)) : 0)

// the period with the biggest saving and its price per month; null without any saving
export function bestPeriod(tf: Tariff) {
    let best: { period: Period; pct: number; perMonth: number; saved: number } | null = null
    for (const p of tf.periods ?? []) {
        const len = p.months + p.days / 30
        if (len <= 0) continue
        const regular = regularCost(tf.monthly_price, p.months, p.days)
        const pct = savingPct(regular, p.price)
        if (pct > (best?.pct ?? 0)) best = { period: p, pct, perMonth: p.price / len, saved: regular - p.price }
    }
    return best
}

export const termKey = (p: Pick<Period, 'months' | 'days'>) => `${p.months}:${p.days}`

// What stays on the balance after an order spends fromBalance of it, and how
// much referral money the server held back (it may spend it only on a price it
// covers whole).
export function balanceAfter(p: { balance: number; balance_referral: number }, price: number, fromBalance: number) {
    const rest = Math.max(0, Math.round((p.balance - fromBalance) * 100) / 100)
    const held = fromBalance < Math.min(p.balance, price) ? Math.min(p.balance_referral, rest) : 0
    return { rest, heldReferral: held }
}

// Savings of terms sorted from short to long, keeping each only on the
// shortest term that reaches it: a longer term saving no more is not promoted.
export const newSavings = (pcts: number[]) => {
    let top = 0
    return pcts.map((p) => (p > top ? ((top = p), p) : 0))
}

// the price of a term per month, in whole currency units ("≈267 / mo")
export const roundPerMonth = (price: number, months: number, days: number) => Math.round(price / (months + days / 30))

// how many whole months of renewals the balance pays for; 0 without a monthly price
export const monthsCovered = (balance: number, monthly: number) => (monthly > 0 ? Math.floor(balance / monthly) : 0)

// whole days from one date to a later one; 0 when either is missing or it is not later
export const daysBetween = (from: string | null, to: string | null) => {
    if (!from || !to) return 0
    return Math.max(0, Math.floor((new Date(to).getTime() - new Date(from).getTime()) / 86_400_000))
}
