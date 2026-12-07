// DevicesBlock — the devices holding a subscription's slots, each with unlink.
import { ActionIcon, Button, Group, Modal, Skeleton, Stack, Text } from '@mantine/core'
import { IconDevices, IconDeviceDesktop, IconDeviceLaptop, IconDeviceMobile, IconX } from '@tabler/icons-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { fmtDate } from '@shared/format'
import { ApiError, deleteDevice, useDevices } from '../api'
import { haptic } from '../telegram'
import type { Device, Subscription } from '../types'
import { useUpgrade } from '../useUpgrade'
import { clientApp } from './clientApp'
import { Row, RowGroup } from './Rows'
import { Slots } from './Slots'

function DeviceIcon({ d }: { d: Device }) {
    const os = `${d.platform} ${d.device_model}`.toLowerCase()
    const Icon = /ios|iphone|ipad|android/.test(os)
        ? IconDeviceMobile
        : /mac/.test(os)
          ? IconDeviceLaptop
          : /windows|linux/.test(os)
            ? IconDeviceDesktop
            : IconDevices
    return <Icon size={22} stroke={1.5} />
}

export function DevicesBlock({ s }: { s: Subscription }) {
    const { t } = useTranslation()
    const queryClient = useQueryClient()
    const devices = useDevices(s.id)
    // the upgrade card says the same about full slots, and more
    const upgradable = useUpgrade(s).options.length > 0
    const [asked, setAsked] = useState<Device | null>(null)
    const limit = s.device_limit ?? 0
    const name = (d: Device) => d.device_model || d.platform || t('devices.unknown')
    // two entries of one phone often differ only by the app, so name it too
    const fullName = (d: Device) => [name(d), clientApp(d.user_agent)].filter(Boolean).join(', ')
    const remove = useMutation({
        mutationFn: (d: Device) => deleteDevice(s.id, d.hwid),
        onSuccess: haptic,
        // also after a failure: the device may be gone already
        onSettled: () => {
            setAsked(null)
            return queryClient.invalidateQueries({ queryKey: ['devices', s.id] })
        }
    })

    // an older panel can't list devices: say what the limit is and no more
    if (devices.error instanceof ApiError && devices.error.code === 'devices_unavailable') {
        return limit > 0 ? (
            <RowGroup>
                <Row icon={<IconDevices size={22} stroke={1.5} />} label={t('sub.devices', { n: limit })} />
            </RowGroup>
        ) : null
    }

    const list = devices.data
    return (
        <Stack gap={8}>
            <RowGroup
                aside={
                    list &&
                    (limit > 0 ? (
                        <Group component="span" gap={8} wrap="nowrap">
                            <Slots limit={limit} used={list.length} />
                            {t('devices.count', { used: list.length, limit })}
                        </Group>
                    ) : (
                        list.length
                    ))
                }
                title={t('devices.title')}
            >
                {devices.isPending ? (
                    <Row label={<Skeleton h={14} w="60%" />} />
                ) : !list ? (
                    <Row
                        label={t('devices.error')}
                        right={
                            <Button onClick={() => devices.refetch()} size="compact-sm" variant="default">
                                {t('errors.retry')}
                            </Button>
                        }
                    />
                ) : list.length === 0 ? (
                    <Row description={t('devices.empty_hint')} label={t('devices.empty')} />
                ) : (
                    list.map((d) => (
                        <Row
                            description={
                                <>
                                    {clientApp(d.user_agent) && (
                                        <Text c="var(--mantine-color-text)" inherit truncate="end">
                                            {clientApp(d.user_agent)}
                                        </Text>
                                    )}
                                    <Text inherit truncate="end">
                                        {[
                                            [d.device_model ? d.platform : '', d.os_version].filter(Boolean).join(' '),
                                            t('devices.seen', { date: fmtDate(d.updated_at) })
                                        ]
                                            .filter(Boolean)
                                            .join(' · ')}
                                    </Text>
                                </>
                            }
                            icon={<DeviceIcon d={d} />}
                            key={d.hwid}
                            label={name(d)}
                            right={
                                <ActionIcon
                                    aria-label={t('devices.remove_label', { name: fullName(d) })}
                                    color="gray"
                                    onClick={() => {
                                        remove.reset()
                                        setAsked(d)
                                    }}
                                    size="lg"
                                    variant="subtle"
                                >
                                    <IconX size={18} />
                                </ActionIcon>
                            }
                        />
                    ))
                )}
            </RowGroup>
            {remove.isError && (
                <Text c="red" size="sm">
                    {t('devices.remove_failed')}
                </Text>
            )}
            {!upgradable && list && limit > 0 && list.length >= limit && (
                <Text c="dimmed" size="sm">
                    {t('devices.full')}
                </Text>
            )}
            <Modal centered onClose={() => setAsked(null)} opened={!!asked} title={t('devices.confirm_title')}>
                <Stack gap="md">
                    <Text size="sm">{asked && t('devices.confirm_text', { name: fullName(asked) })}</Text>
                    <Group gap="sm" grow>
                        <Button onClick={() => setAsked(null)} variant="default">
                            {t('devices.cancel')}
                        </Button>
                        <Button color="red" loading={remove.isPending} onClick={() => asked && remove.mutate(asked)}>
                            {t('devices.remove')}
                        </Button>
                    </Group>
                </Stack>
            </Modal>
        </Stack>
    )
}
