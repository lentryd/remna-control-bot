// What a subscription is running into and the tariffs that would lift it.
import { useDevices, useTariffs } from './api'
import type { Subscription } from './types'
import { hitLimits, upgradesFor } from './upgrade'

export function useUpgrade(s: Subscription) {
    const devicesUsed = useDevices(s.id).data?.length ?? 0
    const tariffs = useTariffs().data ?? []
    return {
        devicesUsed,
        hit: hitLimits(s, devicesUsed),
        options: upgradesFor(s, devicesUsed, tariffs),
        current: tariffs.find((tf) => (s.tariff_id != null ? tf.id === s.tariff_id : tf.name === s.tariff))
    }
}
