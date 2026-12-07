// UpgradeCard — shown where a limit bites: what stops working, what changes on
// the bigger tariff and what it costs today.
import { Anchor, Card, Group, Stack, Text } from '@mantine/core'
import { IconArrowRight } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { fmtBytes, fmtDate, fmtMoney } from '@shared/format'
import { useOrderQuote } from '../api'
import { bestPeriod, termKey } from '../pricing'
import { checkoutChange, checkoutRenew, isExpired } from '../renew'
import type { Subscription } from '../types'
import { useUpgrade } from '../useUpgrade'
import { CtaButton } from './CtaButton'
import { Slots } from './Slots'
import classes from './upgrade.module.css'

function Side({ name, value, used, limit, next }: { name: string; value: string; used?: number; limit?: number; next?: boolean }) {
    return (
        <Stack className={classes.side} data-next={next || undefined} gap={4}>
            <Text c="dimmed" size="xs" truncate="end">{name}</Text>
            <Text className="num" fw={600} size="lg">{value}</Text>
            {used !== undefined && !!limit && (
                <span className={classes.slots}>
                    <Slots limit={limit} used={used} />
                </span>
            )}
        </Stack>
    )
}

// place: running out of traffic belongs under the main card, full device slots
// under the device list.
export function UpgradeCard({ s, place }: { s: Subscription; place: 'top' | 'devices' }) {
    const { t } = useTranslation()
    const navigate = useNavigate()
    const { options, hit, devicesUsed, current } = useUpgrade(s)
    const target = options[0]
    const shown = !!target && (place === 'top') === hit.traffic
    const expired = isExpired(s)
    // the same price the checkout will show
    const quote = useOrderQuote(shown && !expired ? { kind: 'change_tariff', item_kind: 'subscription', item_id: s.id, tariff_id: target.id } : null)
    if (!shown) return null

    const change = quote.data?.change
    const left = Math.max(0, s.limit_bytes - s.used_bytes)
    const devices = s.device_limit ?? 0
    const slots = target.hwid_limit ?? 0
    const size = (bytes: number) => (bytes > 0 ? fmtBytes(bytes) : t('upgrade.unlimited'))
    // a price override survives a tariff change, and then the tariff's own
    // prices, discounts included, are not what this customer pays
    const override = !!current && s.price !== current.monthly_price
    const monthly = override ? s.price : target.monthly_price
    const best = override ? null : bestPeriod(target)

    const title = hit.traffic && hit.devices
        ? t('upgrade.title_both')
        : hit.devices
          ? t('upgrade.title_devices')
          : left === 0 || s.status === 'LIMITED'
            ? t('upgrade.title_traffic_out')
            : t('upgrade.title_traffic', { size: fmtBytes(left) })

    let action = t('upgrade.switch_to', { name: target.name })
    if (expired) action = t(best ? 'upgrade.renew_from' : 'upgrade.renew_for', { price: fmtMoney(best ? best.perMonth : monthly) })
    const renewal = `${checkoutRenew(s.id)}&tariff_id=${target.id}${best ? `&term=${termKey(best.period)}` : ''}`
    if (!expired && hit.devices && !hit.traffic) action = t('upgrade.add_slots', { count: slots - devices })
    if (!expired && hit.traffic && !hit.devices) {
        action = target.traffic_limit_bytes > 0 ? t('upgrade.raise_to', { size: fmtBytes(target.traffic_limit_bytes) }) : t('upgrade.go_unlimited')
    }
    if (change && change.surcharge > 0) action += ` · ${fmtMoney(change.surcharge)}`

    const bonus = !hit.traffic && s.limit_bytes > 0 && (target.traffic_limit_bytes === 0 || target.traffic_limit_bytes > s.limit_bytes)
        ? target.traffic_limit_bytes > 0 ? t('upgrade.plus_traffic', { size: fmtBytes(target.traffic_limit_bytes) }) : t('upgrade.plus_unlimited')
        : !hit.devices && slots > devices && devices > 0
          ? t('upgrade.plus_devices', { count: slots })
          : null

    return (
        <Card className={classes.card} padding="lg" radius="lg" withBorder>
            <Stack gap="md">
                <Text fw={600} size="lg">{title}</Text>
                <Group gap="sm" wrap="nowrap">
                    <Side
                        limit={devices}
                        name={s.tariff}
                        used={hit.devices ? devicesUsed : undefined}
                        value={hit.devices ? t('devices.count', { used: devicesUsed, limit: devices }) : size(s.limit_bytes)}
                    />
                    <IconArrowRight className={classes.arrow} size={18} />
                    <Side
                        limit={slots}
                        name={target.name}
                        next
                        used={hit.devices ? devicesUsed : undefined}
                        value={hit.devices ? t('devices.count', { used: devicesUsed, limit: slots }) : size(target.traffic_limit_bytes)}
                    />
                </Group>
                {bonus && <Text size="sm">{bonus}</Text>}
                <Stack gap={6}>
                    <CtaButton
                        fullWidth
                        onClick={() => navigate(expired ? renewal : checkoutChange(s.id, target.id))}
                        size="md"
                    >
                        {action}
                    </CtaButton>
                    {change && (
                        <Text c="dimmed" size="xs" ta="center">
                            {change.surcharge > 0 ? t('upgrade.surcharge_until', { date: fmtDate(change.expire_at ?? s.expire_at) }) : t('upgrade.no_surcharge')}
                        </Text>
                    )}
                </Stack>
                {(hit.devices || options.length > 1) && (
                    <Group gap="xs" justify="space-between">
                        <Text c="dimmed" size="sm">{hit.devices && t('upgrade.or_unlink')}</Text>
                        {options.length > 1 && (
                            <Anchor component="button" onClick={() => navigate('/tariffs')} size="sm">{t('upgrade.others')}</Anchor>
                        )}
                    </Group>
                )}
            </Stack>
        </Card>
    )
}
