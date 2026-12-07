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
