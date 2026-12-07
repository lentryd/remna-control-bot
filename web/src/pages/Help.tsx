// Help.tsx — what to try when the VPN does not work, and the way to support.
import { Accordion, Stack, Text, Title } from '@mantine/core'
import { useTranslation } from 'react-i18next'

import type { Profile } from '../types'
import { HelpLink } from '../ui/HelpLink'

const TOPICS = ['no_connect', 'slow', 'new_device', 'payment'] as const

export function Help({ p }: { p: Profile }) {
    const { t } = useTranslation()
    return (
        <Stack gap="lg">
            <Title order={3}>{t('help.title')}</Title>
            <Accordion radius="md" variant="separated">
                {TOPICS.map((k) => (
                    <Accordion.Item key={k} value={k}>
                        <Accordion.Control>{t(`help.faq.${k}.q`)}</Accordion.Control>
                        <Accordion.Panel>
                            <Text size="sm" style={{ whiteSpace: 'pre-line' }}>{t(`help.faq.${k}.a`)}</Text>
                        </Accordion.Panel>
                    </Accordion.Item>
                ))}
            </Accordion>
            {p.support_url ? <HelpLink support={p.support_url} /> : <Text c="dimmed" size="sm">{t('help.no_support')}</Text>}
        </Stack>
    )
}
