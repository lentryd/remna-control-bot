// orderStatus.ts — which orders still wait for the customer or for a check.
import type { Order } from '../types'

const OPEN: Order['status'][] = ['new', 'awaiting_payment', 'awaiting_receipt', 'pending_review', 'approving']

export const isOpenOrder = (s: Order['status']) => OPEN.includes(s)
