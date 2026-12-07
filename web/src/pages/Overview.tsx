// Overview.tsx — the home screen: the primary subscription and its devices,
// then rows to everything else. Without subscriptions, the start card.
import { Button, Card, Stack, Text, Title } from '@mantine/core'
import { IconPackages, IconSettings, IconAdjustments, IconLifebuoy, IconWallet } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { fmtMoney } from '@shared/format'
import { monthsCovered } from '../pricing'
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
                {primary && (
                    <Row
                        icon={<IconPackages {...icon} />}
                        label={others.length > 0 ? t('home.more', { count: others.length }) : t('home.all_subs')}
                        onClick={() => navigate('/subscriptions')}
                        value={others.some(needsRenewal) && <Text c="yellow" inherit>{t('home.attention')}</Text>}
                    />
                )}
                <Row
                    description={p.monthly > 0 && (monthsCovered(p.balance, p.monthly) > 0 ? t('overview.covers', { count: monthsCovered(p.balance, p.monthly) }) : t('overview.covers_none'))}
                    icon={<IconWallet {...icon} />}
                    label={t('overview.balance')}
                    onClick={() => navigate('/balance')}
                    value={fmtMoney(p.balance)}
                />
                <Row icon={<IconLifebuoy {...icon} />} label={t('help.title')} onClick={() => navigate('/help')} />
            </RowGroup>
        </Stack>
    )
}
