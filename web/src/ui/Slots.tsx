// Slots — device places as dots, taken ones filled: the app's one signature
// mark, in the device list header and on the upgrade card.
import { Group } from '@mantine/core'

import classes from './slots.module.css'

const MAX_DOTS = 12

export function Slots({ used, limit }: { used: number; limit: number }) {
    if (limit <= 0 || limit > MAX_DOTS) return null
    return (
        <Group aria-hidden component="span" gap={4} wrap="nowrap">
            {Array.from({ length: limit }, (_, i) => (
                <span className={classes.dot} data-taken={i < used || undefined} key={i} />
            ))}
        </Group>
    )
}
