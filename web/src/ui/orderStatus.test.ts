import { expect, test } from 'bun:test'

import { isOpenOrder } from './orderStatus'

test('orders still waiting are open', () => {
    for (const s of ['new', 'awaiting_payment', 'awaiting_receipt', 'pending_review', 'approving'] as const) expect(isOpenOrder(s)).toBe(true)
})
test('finished orders are not', () => {
    for (const s of ['approved', 'credited', 'failed', 'rejected', 'expired', 'cancelled'] as const) expect(isOpenOrder(s)).toBe(false)
})
