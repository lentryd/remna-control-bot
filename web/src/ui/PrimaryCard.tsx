// PrimaryCard — the one prominent surface for a subscription: how long it
// lasts, what is left of the traffic, and the two things to do with it.
import { Button, Card, Flex, Group, Progress, Stack, Text } from '@mantine/core'
import { IconPlugConnected } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { daysUntil, fmtBytes, fmtDate } from '@shared/format'
import { checkoutRenew, isExpired, needsRenewal } from '../renew'
import { openExternal } from '../telegram'
import type { Subscription } from '../types'
import { CtaButton } from './CtaButton'
import { ResetInfo } from './ResetInfo'
import { StateBadge } from './StateBadge'
import { trafficColor, trafficPct } from './traffic'

// The headline: time left in words, "forever", or the state when there is no date.
export function useTerm(s: Subscription) {
    const { t } = useTranslation()
    if (s.unlimited) return { value: t('info.remaining_forever'), until: '' }
    const days = daysUntil(s.expire_at)
    if (days === null) return { value: t(`sub.status.${s.status}`, { defaultValue: s.status }), until: '' }
    const date = fmtDate(s.expire_at)
    if (isExpired(s)) return { value: t('info.remaining_expired'), until: date }
    return { value: days < 1 ? t('info.remaining_today') : t('info.remaining_days', { count: days }), until: t('info.remaining_until', { date }) }
}

export function PrimaryCard({ s, connect }: { s: Subscription; connect?: boolean }) {
    const { t } = useTranslation()
    const navigate = useNavigate()
    const term = useTerm(s)
    const expired = isExpired(s)
    // the bar and limit follow the traffic limit, not the term: a forever subscription can still be limited
    const limited = s.limit_bytes > 0
    const pct = trafficPct(s.used_bytes, s.limit_bytes)
    const canConnect = connect && !!s.url
    return (
        <Card padding="lg" radius="lg" withBorder>
            <Stack gap="md">
                <Group justify="space-between" wrap="nowrap">
                    <Text c="dimmed" fw={500} miw={0} truncate="end">
                        {s.title}
                    </Text>
                    <StateBadge expireAt={s.expire_at} status={s.status} unlimited={s.unlimited} />
                </Group>
                <Group align="baseline" gap="sm">
                    <Text c={expired ? 'red' : needsRenewal(s) ? 'yellow' : undefined} className="num" fw={600} fz={34} lh={1.1}>
                        {term.value}
                    </Text>
                    {term.until && (
                        <Text c="dimmed" size="sm">
                            {term.until}
                        </Text>
                    )}
                </Group>
                <Stack gap={6}>
                    <Group justify="space-between" wrap="nowrap">
                        <Text size="sm">{t('sub.traffic')}</Text>
                        <Text c="dimmed" className="num" size="sm">
                            {fmtBytes(s.used_bytes)} / {limited ? fmtBytes(s.limit_bytes) : '∞'}
                        </Text>
                    </Group>
                    {limited && <Progress color={trafficColor(pct)} radius="xl" size="sm" value={pct} />}
                    {limited && pct >= 80 && (
                        <Text c={trafficColor(pct)} size="xs">{t(pct >= 100 ? 'sub.limit_reached' : 'sub.limit_near', { context: s.reset_strategy === 'NO_RESET' ? 'renew' : undefined })}</Text>
                    )}
                    {!expired && (
                        <ResetInfo expireAt={s.expire_at} limitBytes={s.limit_bytes} resetAt={s.reset_at} strategy={s.reset_strategy} variant="compact" />
                    )}
                </Stack>
                {(!s.unlimited || canConnect) && (
                    <Flex gap="sm" wrap="wrap">
                        {!s.unlimited && (
                            <CtaButton flex="1 1 140px" onClick={() => navigate(checkoutRenew(s.id))} size="md">
                                {expired ? t('renew.button_expired') : t('renew.button')}
                            </CtaButton>
                        )}
                        {canConnect && (
                            <Button flex="1 1 140px" leftSection={<IconPlugConnected size={18} />} onClick={() => openExternal(s.url)} radius="md" size="md" variant="default">
                                {t('home.connect')}
                            </Button>
                        )}
                    </Flex>
                )}
            </Stack>
        </Card>
    )
}
