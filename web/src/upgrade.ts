// upgrade.ts — which tariffs lift the limits a subscription is running into.
import type { Subscription, Tariff } from './types'

const SUGGESTED = 2

export const hitLimits = (s: Subscription, devicesUsed: number) => ({
    devices: !!s.device_limit && devicesUsed >= s.device_limit,
    traffic: s.limit_bytes > 0 && (s.status === 'LIMITED' || s.used_bytes >= s.limit_bytes * 0.8)
})

// Base tariffs that raise a hit limit without lowering the other one, the ones
// solving everything first and only then by price.
export function upgradesFor(s: Subscription, devicesUsed: number, tariffs: Tariff[]): Tariff[] {
    const hit = hitLimits(s, devicesUsed)
    if (s.unlimited || s.status === 'DISABLED' || (!hit.devices && !hit.traffic)) return []

    const devices = s.device_limit ?? 0
    const traffic = (tf: Tariff) => tf.traffic_limit_bytes || Infinity // 0 is unlimited
    const had = s.limit_bytes || Infinity
    const moreDevices = (tf: Tariff) => (tf.hwid_limit ?? 0) > devices
    const moreTraffic = (tf: Tariff) => traffic(tf) > had

    const options = tariffs
        .filter((tf) => tf.kind === 'base' && (s.tariff_id != null ? tf.id !== s.tariff_id : tf.name !== s.tariff))
        .filter((tf) => (tf.hwid_limit == null || tf.hwid_limit >= devices) && traffic(tf) >= had)
        .filter((tf) => (hit.devices && moreDevices(tf)) || (hit.traffic && moreTraffic(tf)))
        .sort((a, b) => a.monthly_price - b.monthly_price)
    const complete = options.filter((tf) => (!hit.devices || moreDevices(tf)) && (!hit.traffic || moreTraffic(tf)))
    return (complete.length > 0 ? complete : options).slice(0, SUGGESTED)
}

export const isCurrentTariff = (s: Pick<Subscription, 'tariff_id' | 'tariff'>, tf: Tariff) => (s.tariff_id != null ? tf.id === s.tariff_id : tf.name === s.tariff)

// Base tariffs a subscription can move to, its own one included and marked.
export const changeOptions = (tariffs: Tariff[], s: Pick<Subscription, 'tariff_id' | 'tariff'>) =>
    tariffs.filter((tf) => tf.kind === 'base').map((tf) => ({ tariff: tf, current: isCurrentTariff(s, tf) }))

// The catalog split into plans and add-ons; onlyAddons hides the plans, for
// "add an add-on" not to read like buying a second subscription.
export const catalog = (all: Tariff[], onlyAddons: boolean) => ({
    base: onlyAddons ? [] : all.filter((tf) => tf.kind === 'base'),
    addons: all.filter((tf) => tf.kind === 'addon'),
})
