// SubscriptionDetails.tsx — everything about one subscription.
import { Button, Stack, Text, Title } from '@mantine/core'
import { IconArrowsExchange, IconExternalLink } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate, useParams } from 'react-router'

import { fmtMoney } from '@shared/format'
import { CopyableFieldShared } from '@shared/ui/copyable-field/copyable-field'
import { useTariffs } from '../api'
import { isExpired } from '../renew'
import { haptic, openExternal } from '../telegram'
import type { Profile } from '../types'
import { AddonGroups } from '../ui/AddonGroups'
import { DevicesBlock } from '../ui/DevicesBlock'
import { PrimaryCard } from '../ui/PrimaryCard'
import { RenewalSplit } from '../ui/RenewalSplit'
import { Row, RowGroup } from '../ui/Rows'
import { UpgradeCard } from '../ui/UpgradeCard'

export function SubscriptionDetails({ p }: { p: Profile }) {
    const { t } = useTranslation()
    const { id } = useParams()
    const navigate = useNavigate()
    const { data: tariffs } = useTariffs()
    const s = p.subscriptions.find((x) => x.id === Number(id))
    if (!s) return <Navigate replace to="/subscriptions" />
    return (
        <Stack gap="lg">
            <Title order={3}>{t('sub.details')}</Title>
            <PrimaryCard s={s} />
            <UpgradeCard place="top" s={s} />
            {/* without the balance taking part it would only repeat the price */}
            {!s.unlimited && s.renewal.from_own + s.renewal.from_referral > 0 && <RenewalSplit r={s.renewal} />}
            {s.unlimited && <Text c="dimmed" size="sm">{t('sub.unlimited_note')}</Text>}
            <DevicesBlock key={s.id} s={s} />
            <UpgradeCard place="devices" s={s} />
            <RowGroup title={t('sub.tariff')}>
                <Row label={s.tariff} value={t('sub.per_month', { price: fmtMoney(s.price) })} />
                {!s.unlimited && !isExpired(s) && (
                    <Row
                        icon={<IconArrowsExchange size={22} stroke={1.5} />}
                        label={t('sub.change_tariff')}
                        onClick={() => navigate(`/checkout?kind=change_tariff&item_kind=subscription&item_id=${s.id}`)}
                    />
                )}
            </RowGroup>
            {s.url && (
                <Stack gap="xs">
                    <div onClick={haptic}>
                        <CopyableFieldShared label={t('sub.link')} size="md" value={s.url} />
                    </div>
                    <Button leftSection={<IconExternalLink size={18} />} onClick={() => openExternal(s.url)} radius="md" size="md" variant="default">
                        {t('sub.open_page')}
                    </Button>
                    <Text c="dimmed" size="xs" ta="center">{t('sub.open_hint')}</Text>
                </Stack>
            )}
            <AddonGroups addons={s.addons} subscriptionExpireAt={s.expire_at} tariffs={tariffs ?? []} />
        </Stack>
    )
}
