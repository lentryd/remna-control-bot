// Subscriptions.tsx — every subscription as a row.
import { Button, Stack, Title } from '@mantine/core'
import { IconPackage, IconPlus } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import type { Profile } from '../types'
import { Empty } from '../ui/Empty'
import { RowGroup } from '../ui/Rows'
import { SubscriptionRow } from '../ui/SubscriptionRow'

export function Subscriptions({ p }: { p: Profile }) {
    const { t } = useTranslation()
    const navigate = useNavigate()
    return (
        <Stack gap="md">
            <Title order={3}>{t('nav.subscriptions')}</Title>
            {p.subscriptions.length === 0 ? (
                <Empty
                    action={{ label: t('overview.start_button'), onClick: () => navigate('/tariffs') }}
                    hint={t('empty.subs_hint')}
                    icon={<IconPackage />}
                    title={t('empty.subs')}
                />
            ) : (
                <>
                    <RowGroup>
                        {[...p.subscriptions].sort((a, b) => Number(b.id === p.primary_id) - Number(a.id === p.primary_id)).map((s) => (
                            <SubscriptionRow key={s.id} s={s} />
                        ))}
                    </RowGroup>
                    <Button leftSection={<IconPlus size={18} />} mt="xs" onClick={() => navigate('/tariffs')} radius="md" size="md" variant="default">
                        {t('sub.connect_more')}
                    </Button>
                </>
            )}
        </Stack>
    )
}
