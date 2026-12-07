// Rows — the app's list language: one surface per group, hairlines between rows.
import { Box, Card, Group, Stack, Text, UnstyledButton } from '@mantine/core'
import { IconChevronRight } from '@tabler/icons-react'
import type { ReactNode } from 'react'

import classes from './rows.module.css'

export function RowGroup({ title, aside, children }: { title?: ReactNode; aside?: ReactNode; children: ReactNode }) {
    return (
        <Stack gap={8}>
            {(title || aside) && (
                <Group gap="sm" justify="space-between" wrap="nowrap">
                    <Text fw={600}>{title}</Text>
                    {aside && (
                        <Text c="dimmed" className="num" component="div" size="sm">
                            {aside}
                        </Text>
                    )}
                </Group>
            )}
            <Card padding={0} radius="lg" withBorder>
                {children}
            </Card>
        </Stack>
    )
}

// A row with its own layout (actions, progress) inside a RowGroup.
export function RowBlock({ children, onClick }: { children: ReactNode; onClick?: () => void }) {
    return onClick ? (
        <UnstyledButton className={classes.block} data-tappable onClick={onClick}>
            {children}
        </UnstyledButton>
    ) : (
        <div className={classes.block}>{children}</div>
    )
}

export interface RowProps {
    icon?: ReactNode
    label: ReactNode
    description?: ReactNode
    value?: ReactNode
    // a control of its own on the right; don't combine with onClick
    right?: ReactNode
    onClick?: () => void
}

export function Row({ icon, label, description, value, right, onClick }: RowProps) {
    const body = (
        <>
            {icon && <Box className={classes.icon}>{icon}</Box>}
            <Box className={classes.text}>
                <Text component="div" size="sm" truncate="end">
                    {label}
                </Text>
                {description && (
                    <Text c="dimmed" component="div" size="xs" truncate="end">
                        {description}
                    </Text>
                )}
            </Box>
            {value && (
                <Text c="dimmed" className={classes.value} component="div" size="sm">
                    {value}
                </Text>
            )}
            {right}
            {onClick && <IconChevronRight className={classes.chevron} size={16} />}
        </>
    )
    return onClick ? (
        <UnstyledButton className={classes.row} data-tappable onClick={onClick}>
            {body}
        </UnstyledButton>
    ) : (
        <div className={classes.row}>{body}</div>
    )
}
