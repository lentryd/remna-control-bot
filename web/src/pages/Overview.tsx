// Overview.tsx — the home screen: the primary subscription and its devices,
// then rows to everything else. Without subscriptions, the start card.
import { Button, Card, Stack, Text, Title } from '@mantine/core'
import { IconPackages, IconSettings, IconTag, IconAdjustments, IconWallet } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { fmtMoney } from '@shared/format'
import { needsRenewal } from '../renew'
import type { Profile } from '../types'
import { CtaButton } from '../ui/CtaButton'
import { DevicesBlock } from '../ui/DevicesBlock'
import { PrimaryCard } from '../ui/PrimaryCard'
import { Row, RowGroup } from '../ui/Rows'
import { UpgradeCard } from '../ui/UpgradeCard'

function StartCard() {
    const { t } = useTranslation()
    const navigate = useNavigate()
    return (
        <Card padding="lg" radius="lg" withBorder>
            <Stack gap="sm">
                <Text fw={600} size="lg">{t('overview.start_title')}</Text>
                <Text c="dimmed" size="sm">{t('overview.start_text')}</Text>
                <CtaButton fullWidth mt="xs" onClick={() => navigate('/tariffs')} size="md">
                    {t('overview.start_button')}
                </CtaButton>
            </Stack>
        </Card>
    )
}

export function Overview({ p }: { p: Profile }) {
    const { t } = useTranslation()
    const navigate = useNavigate()
    const primary = p.subscriptions.find((s) => s.id === p.primary_id) ?? p.subscriptions[0]
    const others = p.subscriptions.filter((s) => s !== primary)
    const icon = { size: 22, stroke: 1.5 }
    return (
        <Stack gap="lg">
            <Title order={3}>{t('nav.overview')}</Title>
            {p.is_admin && (
                <Button leftSection={<IconSettings size={18} />} onClick={() => navigate('/admin')} variant="default">
                    {t('overview.manage')}
                </Button>
            )}
            {primary ? (
                <>
                    <PrimaryCard connect s={primary} />
                    <UpgradeCard place="top" s={primary} />
                    <DevicesBlock key={primary.id} s={primary} />
                    <UpgradeCard place="devices" s={primary} />
                </>
            ) : (
                <StartCard />
            )}
            <RowGroup>
                {primary && (
                    <Row
                        description={primary.tariff}
                        icon={<IconAdjustments {...icon} />}
                        label={t('home.details')}
                        onClick={() => navigate(`/subscriptions/${primary.id}`)}
                    />
                )}
                {others.length > 0 && (
                    <Row
                        icon={<IconPackages {...icon} />}
                        label={t('home.more', { count: others.length })}
                        onClick={() => navigate('/subscriptions')}
                        value={others.some(needsRenewal) && <Text c="yellow" inherit>{t('home.attention')}</Text>}
                    />
                )}
                <Row
                    description={p.monthly > 0 && t('overview.monthly_line', { sum: fmtMoney(p.monthly) })}
                    icon={<IconWallet {...icon} />}
                    label={t('overview.balance')}
                    onClick={() => navigate('/balance')}
                    value={fmtMoney(p.balance)}
                />
                {primary && <Row icon={<IconTag {...icon} />} label={t('overview.tariffs')} onClick={() => navigate('/tariffs')} />}
            </RowGroup>
        </Stack>
    )
}
