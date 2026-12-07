// HelpLink — the way to support, shown wherever the customer may be stuck.
// Nothing when no support link is set.
import { Button } from '@mantine/core'
import { IconLifebuoy } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'

import { openExternal, tg } from '../telegram'

export const openSupport = (url: string) => (tg && /^https:\/\/t\.me\//.test(url) ? tg.openTelegramLink(url) : openExternal(url))

export function HelpLink({ support, label }: { support: string; label?: string }) {
    const { t } = useTranslation()
    if (!support) return null
    return (
        <Button leftSection={<IconLifebuoy size={18} />} onClick={() => openSupport(support)} radius="md" variant="subtle">
            {label ?? t('help.contact')}
        </Button>
    )
}
