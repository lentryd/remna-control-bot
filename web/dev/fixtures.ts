// Canned API answers for `MOCK=1 bun run dev`. Never part of the build.
import { termCost } from '../src/pricing'
import type { Addon, Device, Order, OrderRequest, Profile, Subscription, Tariff } from '../src/types'

const day = 24 * 3600 * 1000
const at = (days: number) => new Date(Date.now() + days * day + 3600 * 1000).toISOString()
const GB = 1024 ** 3

const renewal = (price: number) => ({ price, from_own: 0, from_referral: 0, to_pay: price })

const sub = (s: Partial<Subscription> & { id: number }): Subscription => ({
    title: 'Личный VPN',
    tariff_id: 1,
    tariff: 'Стандарт',
    price: 300,
    status: 'ACTIVE',
    expire_at: at(23),
    unlimited: false,
    used_bytes: 42 * GB,
    limit_bytes: 100 * GB,
    device_limit: 3,
    url: 'https://sub.example.com/abc123',
    addons: [],
    reset_at: at(12),
    reset_strategy: 'MONTH',
    renewal: renewal(300),
    ...s
})

const addon: Addon = {
    id: 5, name: 'white', tariff: 'Белые списки', tariff_id: 3, price: 100, included: false, status: 'ACTIVE',
    expire_at: at(18), unlimited: false, used_bytes: 3 * GB, limit_bytes: 20 * GB, reset_at: at(12), reset_strategy: 'MONTH'
}

const device = (hwid: string, d: Partial<Device>): Device => ({
    hwid, platform: '', os_version: '', device_model: '', user_agent: '', created_at: at(-40), updated_at: at(-1), ...d
})

const phone = device('a1', { platform: 'iOS', os_version: '18.1', device_model: 'iPhone 15 Pro', user_agent: 'Happ/3.2.1/ios CFNetwork/1568' })
const samePhone = device('a2', { ...phone, hwid: 'a2', user_agent: 'Streisand/1.6.40', updated_at: at(-12) })
const mac = device('b2', { platform: 'macOS', os_version: '15.2', device_model: 'MacBook Air', user_agent: 'v2rayN/7.4.2', updated_at: at(-6) })
const unknown = device('c3', {})

const subscriptions: Record<string, Subscription[]> = {
    single: [sub({ id: 1, addons: [addon] })],
    multi: [
        sub({ id: 1, expire_at: at(3), addons: [addon] }),
        sub({ id: 2, title: 'Семейная подписка для родителей и дачи с очень длинным названием', status: 'EXPIRED', expire_at: at(-4) }),
        sub({ id: 3, title: 'Роутер', expire_at: at(60), device_limit: null, limit_bytes: 0 })
    ],
    full: [sub({ id: 1 })],
    nodevices: [sub({ id: 1, used_bytes: 0 })],
    unavailable: [sub({ id: 1 })],
    'fail-remove': [sub({ id: 1 })],
    empty: [],
    nolimit: [sub({ id: 1, device_limit: null })],
    traffic: [sub({ id: 1, used_bytes: 92 * GB })],
    unlimited: [sub({ id: 1, unlimited: true, expire_at: at(365 * 70), limit_bytes: 0, reset_strategy: 'NO_RESET', reset_at: null })]
}

export const devices: Record<string, Device[]> = {
    full: [phone, samePhone, unknown],
    nodevices: [],
    nolimit: []
}
export const defaultDevices = [phone, mac]

export function profile(scenario: string): Profile {
    const subs = subscriptions[scenario] ?? subscriptions.single
    return {
        primary_id: subs[0]?.id ?? 0,
        support_url: 'https://t.me/support',
        ref_percent: 10,
        id: 1,
        name: 'Аня',
        balance: 350,
        balance_own: 300,
        balance_referral: 50,
        monthly: subs.length * 300,
        nearest_expire_at: subs[0]?.expire_at ?? null,
        subscriptions: subs,
        ledger: [
            { type: 'payment', amount: 600, date: at(-8) },
            { type: 'charge', amount: -300, date: at(-8) },
            { type: 'referral', amount: 50, date: at(-35) }
        ],
        referrals: [
            { name: 'Борис', active: true, earned: 50 },
            { name: 'Катя', active: false, earned: 0 }
        ],
        referrals_earned: 50,
        ref_link: 'https://t.me/example_bot?start=ref_abc',
        currency: 'RUB',
        is_admin: false
    }
}

export const tariffs: Tariff[] = [
    { id: 1, kind: 'base', name: 'Стандарт', description: 'Для телефона и ноутбука', addon_name: '', monthly_price: 300, traffic_limit_bytes: 100 * GB, hwid_limit: 3, periods: [{ months: 3, days: 0, price: 800 }], includes: [] },
    { id: 2, kind: 'base', name: 'Семейный', description: 'На всю семью', addon_name: '', monthly_price: 600, traffic_limit_bytes: 0, hwid_limit: 8, periods: [{ months: 3, days: 0, price: 1620 }, { months: 12, days: 0, price: 6000 }], includes: [] },
    { id: 3, kind: 'addon', name: 'Белые списки', description: 'Работает, когда мобильный оператор ограничивает интернет', addon_name: 'white', monthly_price: 100, traffic_limit_bytes: 20 * GB, hwid_limit: null, periods: null, includes: [] }
]

export const orders: Order[] = [
    { id: 'o1', number: '1042', kind: 'topup', title: 'Пополнение баланса', price: 600, from_balance: 0, to_pay: 600, paid: 600, method: 'transfer', status: 'approved', created_at: at(-8) }
]

// Prices a renewal or a purchase from the tariff, split against the balance.
export function quote(scenario: string, r: OrderRequest) {
    const me = profile(scenario)
    const sub = me.subscriptions.find((s) => s.id === r.item_id)
    const tariff = tariffs.find((tf) => tf.id === (r.tariff_id ?? sub?.tariff_id))
    const price = r.kind === 'topup' ? (r.amount ?? 0) : tariff ? termCost(tariff.monthly_price, tariff.periods ?? [], r.months ?? 1, r.days ?? 0) : 300
    const from = r.kind === 'topup' ? 0 : Math.min(me.balance, price)
    const title = r.kind === 'renew' ? `Продление «${sub?.title}»${r.tariff_id ? ` на тарифе «${tariff?.name}»` : ''}` : (tariff?.name ?? 'Пополнение баланса')
    const split = { title, price, from_balance: from, to_pay: price - from, methods: price > from ? ['manual'] : ['balance'] }
    if (r.kind !== 'change_tariff' || !sub || !tariff) return split
    const days = Math.max(0, Math.floor((new Date(sub.expire_at!).getTime() - Date.now()) / day))
    const surcharge = Math.round(((tariff.monthly_price - sub.price) * days) / 30)
    const paid = Math.max(0, surcharge)
    const covered = Math.min(me.balance, paid)
    return {
        ...split, title: `Смена тарифа «${sub.title}» → «${tariff.name}»`, price: paid, from_balance: covered, to_pay: paid - covered,
        methods: paid > covered ? ['manual'] : ['balance'], change: { surcharge, expire_at: sub.expire_at, exchange_days: 0, addons: [] }
    }
}
