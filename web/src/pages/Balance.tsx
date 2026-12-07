// Balance.tsx — totals and full history grouped by month.
import { Box, Button, Card, Group, SimpleGrid, Stack, Text, Title } from '@mantine/core'
import { IconPlus, IconReceipt } from '@tabler/icons-react'
import dayjs from 'dayjs'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { fmtDate, fmtMoney } from '@shared/format'
import type { LedgerEntry, Profile } from '../types'
import { Empty } from '../ui/Empty'
import { OrdersList } from '../ui/OrdersList'
import { Row, RowGroup } from '../ui/Rows'
import classes from './balance.module.css'

export function Balance({ p }: { p: Profile }) {
    const { t } = useTranslation()
    const navigate = useNavigate()
    const months = new Map<string, LedgerEntry[]>()
    for (const e of p.ledger) {
        const key = dayjs(e.date).format('MMMM YYYY')
        months.set(key, [...(months.get(key) ?? []), e])
    }
    return (
        <Stack gap="lg">
            <Title order={3}>{t('balance.title')}</Title>
            <Card padding="lg" radius="lg" withBorder>
                <Group justify="space-between" wrap="nowrap">
                    <Stack gap={2}>
                        <Text c="dimmed" size="sm">{t('balance.available')}</Text>
                        <Text fw={600} lh={1.1} size="32px" style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtMoney(p.balance)}</Text>
                    </Stack>
                </Group>
                <SimpleGrid cols={2} mt="md" spacing="sm">
                    <Box className={classes.part}>
                        <Text c="dimmed" size="xs">{t('balance.own')}</Text>
                        <Text fw={600}>{fmtMoney(p.balance_own)}</Text>
                    </Box>
                    <Box className={classes.part}>
                        <Text c="dimmed" size="xs">{t('balance.referral')}</Text>
                        <Text c={p.balance_referral > 0 ? 'teal' : undefined} fw={600}>{fmtMoney(p.balance_referral)}</Text>
                    </Box>
                </SimpleGrid>
                <Button fullWidth leftSection={<IconPlus size={18} />} mt="md" onClick={() => navigate('/checkout?kind=topup')} radius="md" size="md">
                    {t('balance.top_up')}
                </Button>
            </Card>
            <OrdersList openOnly />
            <Text fw={600}>{t('balance.history')}</Text>
            {p.ledger.length === 0 ? (
                <Empty icon={<IconReceipt />} title={t('empty.ledger')} />
            ) : (
                [...months].map(([month, items]) => (
                    <RowGroup key={month} title={<Text c="dimmed" inherit size="sm" tt="capitalize">{month}</Text>}>
                        {items.map((e, i) => (
                            <Row
                                description={fmtDate(e.date)}
                                key={i}
                                label={t(`balance.types.${e.type}`, { defaultValue: e.type })}
                                value={
                                    <Text c={e.amount >= 0 ? 'teal' : 'var(--mantine-color-text)'} fw={600} inherit>
                                        {e.amount > 0 ? '+' : ''}
                                        {fmtMoney(e.amount)}
                                    </Text>
                                }
                            />
                        ))}
                    </RowGroup>
                ))
            )}
        </Stack>
    )
}
