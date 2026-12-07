// SubscriptionRow — one subscription in the list: title and status, time left,
// traffic, tariff and add-on count.
import { Group, Progress, Stack, Text } from '@mantine/core'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { fmtBytes } from '@shared/format'
import { isExpired } from '../renew'
import type { Subscription } from '../types'
import { useTerm } from './PrimaryCard'
import { RowBlock } from './Rows'
import { StateBadge } from './StateBadge'
import { trafficColor, trafficPct } from './traffic'

export function SubscriptionRow({ s }: { s: Subscription }) {
    const { t } = useTranslation()
    const navigate = useNavigate()
    const term = useTerm(s)
    // the bar and limit follow the traffic limit, not the term: a forever subscription can still be limited
    const showBar = s.limit_bytes > 0
    const pct = trafficPct(s.used_bytes, s.limit_bytes)
    return (
        <RowBlock onClick={() => navigate(`/subscriptions/${s.id}`)}>
            <Stack gap="xs">
                <Group justify="space-between" wrap="nowrap">
                    <Text fw={600} miw={0} truncate="end">
                        {s.title}
                    </Text>
                    <StateBadge expireAt={s.expire_at} status={s.status} unlimited={s.unlimited} />
                </Group>
                <Text className="num" size="sm">
                    {isExpired(s) ? t('sub.expired_on', { date: term.until }) : [term.value, term.until].filter(Boolean).join(' · ')}
                </Text>
                <Group justify="space-between" wrap="nowrap">
                    <Text c="dimmed" className="num" size="xs" style={{ flexShrink: 0 }}>
                        {fmtBytes(s.used_bytes)} / {showBar ? fmtBytes(s.limit_bytes) : '∞'}
                    </Text>
                    <Text c="dimmed" miw={0} size="xs" truncate="end">
                        {s.tariff}
                        {s.addons.length > 0 && ` · ${t('sub.addons_count', { count: s.addons.length })}`}
                    </Text>
                </Group>
                {showBar && <Progress color={isExpired(s) ? 'gray' : trafficColor(pct)} radius="xl" size="xs" value={pct} />}
            </Stack>
        </RowBlock>
    )
}
