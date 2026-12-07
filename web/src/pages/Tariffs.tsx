// Tariffs.tsx — the catalog as cards worth tapping: price up front, what's
// included, savings for longer terms and a bright "choose" button.
// ?kind=addons shows the add-ons alone.
import { Button, Card, Group, List, Modal, SegmentedControl, Select, Stack, Text, ThemeIcon, Title } from '@mantine/core'
import { IconBolt, IconCheck, IconDevices, IconGauge, IconGift, IconPuzzle } from '@tabler/icons-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router'

import { fmtBytes, fmtMoney } from '@shared/format'
import { useProfile, useTariffs } from '../api'
import { bestPeriod, roundPerMonth, termKey } from '../pricing'
import type { Tariff } from '../types'
import { changeCandidates, checkoutChange } from '../renew'
import { catalog, isCurrentTariff } from '../upgrade'
import { term } from '../term'
import { CtaButton } from '../ui/CtaButton'
import { Empty } from '../ui/Empty'
import { OldPrice } from '../ui/OldPrice'
import { PageSkeleton } from '../ui/PageSkeleton'
import classes from './tariffs.module.css'

function TariffCard({ tf, primary }: { tf: Tariff; primary?: boolean }) {
    const { t } = useTranslation()
    const best = bestPeriod(tf)
    const addon = tf.kind === 'addon'
    const navigate = useNavigate()
    const profile = useProfile()
    const [choosing, setChoosing] = useState(false)
    const [choice, setChoice] = useState<'new' | 'update'>('update')
    const [picked, setPicked] = useState<string | null>(null)
    // while the profile loads (or fails) the plain CTA stays
    const mine = !addon && !!profile.data?.subscriptions.some((s) => isCurrentTariff(s, tf))
    const candidates = !addon && profile.data ? changeCandidates(profile.data.subscriptions, tf.id, tf.name) : []
    const newUrl = `/checkout?kind=${addon ? 'addon' : 'subscribe'}&tariff_id=${tf.id}${best ? `&term=${termKey(best.period)}` : ''}`
    const subId = candidates.find((s) => String(s.id) === picked)?.id ?? candidates[0]?.id
    const go = () => {
        setChoosing(false)
        navigate(choice === 'update' && subId != null ? checkoutChange(subId, tf.id) : newUrl)
    }
    return (
        <Card className={classes.card} data-addon={addon || undefined} padding="lg" radius="lg" withBorder>
            <Stack gap="md">
                <Group align="flex-start" justify="space-between" wrap="nowrap">
                    <Stack gap={2} style={{ minWidth: 0 }}>
                        {addon && <Text c="dimmed" size="xs">{t('tariffs.addon')}</Text>}
                        <Text fw={600} size="xl" truncate="end">{tf.name}</Text>
                    </Stack>
                    {mine && <Text c="dimmed" size="sm">{t('tariffs.yours')}</Text>}
                </Group>

                <Stack gap={4}>
                    <Group align="stretch" gap={8} wrap="nowrap">
                        <Text className={classes.price}>{best ? `≈${fmtMoney(roundPerMonth(best.period.price, best.period.months, best.period.days))}` : fmtMoney(tf.monthly_price)}</Text>
                        <Stack gap={0} justify={best ? 'space-between' : 'flex-end'}>
                            {best && <OldPrice size="sm">{fmtMoney(tf.monthly_price)}</OldPrice>}
                            <Text c="dimmed">{t('tariffs.per_month')}</Text>
                        </Stack>
                    </Group>
                    {best && (
                        <Text c="dimmed" size="xs">
                            {t('tariffs.best_total', { sum: fmtMoney(best.period.price), term: term(best.period, t) })}
                            {' · '}
                            <Text c="teal" component="span" fw={500} size="xs">{t('tariffs.saving', { sum: fmtMoney(best.saved) })}</Text>
                        </Text>
                    )}
                </Stack>

                {tf.description && <Text size="sm">{tf.description}</Text>}

                <List center icon={<ThemeIcon color="gray" radius="xl" size={20} variant="light"><IconCheck size={13} /></ThemeIcon>} spacing={6} size="sm">
                    {addon ? (
                        <List.Item icon={<ThemeIcon color="gray" radius="xl" size={20} variant="light"><IconPuzzle size={13} /></ThemeIcon>}>
                            {t('tariffs.addon_hint')}
                        </List.Item>
                    ) : null}
                    <List.Item icon={<ThemeIcon color="gray" radius="xl" size={20} variant="light"><IconGauge size={13} /></ThemeIcon>}>
                        {tf.traffic_limit_bytes > 0 ? t('tariffs.traffic', { size: fmtBytes(tf.traffic_limit_bytes) }) : t('tariffs.traffic_unlimited')}
                    </List.Item>
                    {tf.hwid_limit !== null && (
                        <List.Item icon={<ThemeIcon color="gray" radius="xl" size={20} variant="light"><IconDevices size={13} /></ThemeIcon>}>
                            {t('tariffs.devices', { count: tf.hwid_limit })}
                        </List.Item>
                    )}
                </List>

                {(tf.includes ?? []).length > 0 && (
                    <Stack className={classes.includes} gap={8}>
                        <Group gap={6}>
                            <IconGift color="var(--app-text-muted)" size={16} stroke={1.5} />
                            <Text c="dimmed" fw={500} size="xs">{t('tariffs.includes_title', { count: tf.includes.length })}</Text>
                        </Group>
                        {tf.includes.map((a) => (
                            <Group gap="xs" key={a.name} wrap="nowrap">
                                <ThemeIcon color="gray" radius="xl" size={22} variant="light"><IconPuzzle size={13} /></ThemeIcon>
                                <Stack gap={0} style={{ minWidth: 0 }}>
                                    <Text fw={500} size="sm" truncate="end">{a.name}</Text>
                                    <Text c="dimmed" size="xs">
                                        {a.traffic_limit_bytes > 0 ? t('tariffs.traffic', { size: fmtBytes(a.traffic_limit_bytes) }) : t('tariffs.traffic_unlimited')}
                                    </Text>
                                </Stack>
                            </Group>
                        ))}
                    </Stack>
                )}

                <Button fullWidth onClick={() => (candidates.length > 0 ? setChoosing(true) : navigate(newUrl))} radius="md" size="lg" variant={primary ? 'filled' : 'default'}>
                    {addon ? t('tariffs.add') : t('tariffs.choose')}
                </Button>
                {candidates.length > 0 && (
                    <Modal centered onClose={() => setChoosing(false)} opened={choosing} title={tf.name}>
                        <Stack gap="md">
                            <SegmentedControl
                                data={[
                                    { value: 'update', label: t('tariffs.choice_update') },
                                    { value: 'new', label: t('tariffs.choice_new') },
                                ]}
                                fullWidth
                                onChange={(v) => setChoice(v as 'new' | 'update')}
                                value={choice}
                            />
                            {choice === 'update' ? (
                                <>
                                    <Text c="dimmed" size="sm">{t('tariffs.update_hint')}</Text>
                                    <Select
                                        allowDeselect={false}
                                        data={candidates.map((s) => ({ value: String(s.id), label: `${s.title} · ${s.tariff}` }))}
                                        label={t('tariffs.pick_subscription')}
                                        onChange={setPicked}
                                        radius="md"
                                        value={subId != null ? String(subId) : null}
                                    />
                                </>
                            ) : (
                                <Text c="dimmed" size="sm">{t('tariffs.new_hint')}</Text>
                            )}
                            <CtaButton fullWidth onClick={go} size="lg">{t('tariffs.continue')}</CtaButton>
                        </Stack>
                    </Modal>
                )}
            </Stack>
        </Card>
    )
}

export function Tariffs() {
    const { t } = useTranslation()
    const q = useTariffs()
    const profile = useProfile()
    const [params] = useSearchParams()
    const onlyAddons = params.get('kind') === 'addons'
    if (q.isPending) return <PageSkeleton />
    const all = q.data ?? []
    const { base, addons } = catalog(all, onlyAddons)
    // one loud button: the first tariff the customer is not on yet
    const subs = profile.data?.subscriptions ?? []
    const offered = base.find((tf) => !subs.some((s) => s.tariff_id === tf.id)) ?? base[0]
    return (
        <Stack gap="lg">
            <Title order={3}>{onlyAddons ? t('tariffs.addons_title') : t('tariffs.title')}</Title>
            {base.length + addons.length === 0 && <Empty icon={<IconBolt />} title={t('tariffs.empty')} />}
            {base.map((tf) => (
                <TariffCard key={tf.id} primary={tf === offered} tf={tf} />
            ))}
            {addons.length > 0 && (
                <>
                    {!onlyAddons && <Title mt="sm" order={4}>{t('tariffs.addons_title')}</Title>}
                    {addons.map((tf) => (
                        <TariffCard key={tf.id} tf={tf} />
                    ))}
                </>
            )}
        </Stack>
    )
}
