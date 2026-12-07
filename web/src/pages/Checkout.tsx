// Checkout.tsx — one page for every paid action: renewals, new subscriptions,
// add-ons, tariff changes and top-ups. Prices come from the server (quote).
import { Alert, Button, Card, CopyButton, Group, NumberInput, Select, SimpleGrid, Skeleton, Stack, Text, ThemeIcon, Title, UnstyledButton } from '@mantine/core'
import { useDebouncedValue } from '@mantine/hooks'
import { IconAlertTriangle, IconBuildingBank, IconCheck, IconClockHour4, IconCopy, IconCreditCard, IconDiscount2, IconInfoCircle, IconPaperclip, IconWallet } from '@tabler/icons-react'
import type { ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router'

import { currencySymbol, fmtDate, fmtMoney } from '@shared/format'
import { ApiError, cancelOrder, createOrder, payFromBalance, requestReceipt, useOrderQuote, useTariffs } from '../api'
import { haptic, openExternal, tg } from '../telegram'
import type { Order, OrderKind, OrderRequest, Period, Profile, Subscription, Tariff, TariffChange } from '../types'
import { CtaButton } from '../ui/CtaButton'
import { ErrorScreen } from '../ui/ErrorScreen'
import { HelpLink } from '../ui/HelpLink'
import { OldPrice } from '../ui/OldPrice'
import { addonName } from '../ui/addonName'
import { RemainingInfo, ResetInfo } from '../ui/ResetInfo'
import { balanceAfter, monthsCovered, newSavings, regularCost, savingPct, termCost, termKey } from '../pricing'
import { isExpired } from '../renew'
import { changeOptions } from '../upgrade'
import { term } from '../term'
import classes from './checkout.module.css'

const key = termKey
const BASE_MONTHS = [1, 3, 6, 12]
const QUICK_AMOUNTS = [300, 500, 1000]
const KINDS: OrderKind[] = ['renew', 'subscribe', 'addon', 'change_tariff', 'topup']
const num = (v: string | null) => (v && Number(v) > 0 ? Number(v) : undefined)

function Row({ label, value, color }: { label: string; value: number; color?: string }) {
    return (
        <Group justify="space-between" wrap="nowrap">
            <Text c="dimmed" size="sm">{label}</Text>
            <Text c={color} fw={600} size="sm">{fmtMoney(value)}</Text>
        </Group>
    )
}

function Header({ subtitle }: { subtitle?: string }) {
    const { t } = useTranslation()
    return (
        <Stack gap={4}>
            <Title order={3}>{t('checkout.title')}</Title>
            {subtitle && <Text c="dimmed" size="sm">{subtitle}</Text>}
        </Stack>
    )
}

// Summary — what is being bought and the total, in the tariff-card style.
function Summary({ title, toPay, label, children }: { title: string; toPay: number; label?: string; children?: ReactNode }) {
    const { t } = useTranslation()
    return (
        <Card className={classes.summary} padding="lg" radius="lg" withBorder>
            <Stack gap="md">
                <Group align="flex-start" justify="space-between" wrap="nowrap">
                    <Stack gap={2} style={{ minWidth: 0 }}>
                        <Text c="dimmed" size="sm">{label ?? t('checkout.to_pay')}</Text>
                        <Text className={classes.total}>{fmtMoney(toPay)}</Text>
                    </Stack>
                </Group>
                <Text fw={600}>{title}</Text>
                {children}
            </Stack>
        </Card>
    )
}

// what is left on the balance, and why referral money was not spent
function BalanceNote({ p, price, fromBalance }: { p: Profile; price: number; fromBalance: number }) {
    const { t } = useTranslation()
    const { rest, heldReferral } = balanceAfter(p, price, fromBalance)
    return (
        <Stack gap={2}>
            <Text c="dimmed" size="sm">{t('checkout.balance_rest', { sum: fmtMoney(rest) })}</Text>
            {heldReferral > 0 && <Text c="dimmed" size="sm">{t('checkout.referral_held', { sum: fmtMoney(heldReferral) })}</Text>}
        </Stack>
    )
}

function Note({ color, icon, children }: { color: string; icon: ReactNode; children: ReactNode }) {
    return (
        <Alert color={color} icon={icon} radius="lg" variant="light">
            {children}
        </Alert>
    )
}

const ACTION_KEYS: Record<string, string> = { include: 'checkout.addon_include', remove: 'checkout.addon_remove', connect: 'checkout.addon_connect' }

// ChangeDetails — what a tariff change does besides the price: the old and new
// plan's limit reset and the add-ons that become included or are removed.
// In exchange mode no add-on credit is applied, so none is shown.
function ChangeDetails({ sub, target, change, exchange }: { sub?: Subscription; target?: Tariff; change: TariffChange; exchange: boolean }) {
    const { t } = useTranslation()
    const addons = change.addons ?? []
    return (
        <Card padding="md" radius="lg" withBorder>
            <Stack gap="sm">
                {sub && (
                    <Stack gap={4}>
                        <Text fw={600} size="sm">{t('checkout.current_plan')}: {sub.tariff}</Text>
                        <ResetInfo expireAt={sub.expire_at} limitBytes={sub.limit_bytes} resetAt={sub.reset_at} strategy={sub.reset_strategy} variant="compact" />
                        <RemainingInfo expireAt={sub.expire_at} unlimited={sub.unlimited} variant="compact" />
                    </Stack>
                )}
                {target && (
                    <Stack gap={4}>
                        <Text fw={600} size="sm">{t('checkout.new_plan')}: {target.name}</Text>
                        <ResetInfo expireAt={null} limitBytes={target.traffic_limit_bytes} resetAt={null} strategy="" variant="compact" />
                    </Stack>
                )}
                {addons.length > 0 && (
                    <Stack gap={4}>
                        <Text fw={600} size="sm">{t('checkout.addons_title')}</Text>
                        {addons.map((a, i) => {
                            const name = addonName(a.tariff_name, a.addon_name)
                            const what = ACTION_KEYS[a.action]
                            return (
                                <Text c="dimmed" key={`${a.addon_id}:${i}`} size="sm">
                                    {name}{what ? ` — ${t(what).toLowerCase()}` : ''}
                                    {a.action === 'include' && a.credit > 0 && !exchange ? ` (${t('checkout.addon_credit', { sum: fmtMoney(a.credit) })})` : ''}
                                </Text>
                            )
                        })}
                    </Stack>
                )}
            </Stack>
        </Card>
    )
}

export function Checkout({ p }: { p: Profile }) {
    const { t } = useTranslation()
    const navigate = useNavigate()
    const qc = useQueryClient()
    const [params] = useSearchParams()
    const kindParam = params.get('kind') as OrderKind
    const kind: OrderKind = KINDS.includes(kindParam) ? kindParam : 'topup'
    const itemKind = params.get('item_kind') === 'addon' ? 'addon' : 'subscription'
    const itemId = num(params.get('item_id'))
    const tariffs = useTariffs()

    const [subId, setSubId] = useState<number | undefined>(itemId ?? (kind === 'addon' && p.subscriptions.length === 1 ? p.subscriptions[0].id : undefined))
    const [pickedTariffId, setTariffId] = useState<number | undefined>(num(params.get('tariff_id')))
    const [chosen, setChosen] = useState<string | null>(null)
    const [amount, setAmount] = useState<number | string>(500)
    const [debouncedAmount] = useDebouncedValue(amount, 300) // the quote follows the amount once typing pauses
    const settling = kind === 'topup' && debouncedAmount !== amount
    const [busy, setBusy] = useState(false)
    const [failed, setFailed] = useState<string | null>(null)
    const [pendingId, setPendingId] = useState<string | null>(null) // created, balance payment not done yet
    const [down, setDown] = useState(false)
    const [mode, setMode] = useState<'surcharge' | 'exchange'>('surcharge')
    const [stale, setStale] = useState(false)
    const [manual, setManual] = useState<{ order: Order; details: string } | null>(null)

    // the tariff whose periods define the term options
    const sub = p.subscriptions.find((s) => s.id === itemId)
    // a change_tariff target from the link (storefront) is only a preselection:
    // drop it once the catalog shows it is the current tariff or not a base one
    const tariffId =
        kind === 'change_tariff' && pickedTariffId && tariffs.data
            ? tariffs.data.some((tf) => tf.id === pickedTariffId && tf.kind === 'base' && (sub?.tariff_id != null ? tf.id !== sub.tariff_id : tf.name !== sub?.tariff))
                ? pickedTariffId
                : undefined
            : pickedTariffId
    // an add-on renewal resolves the add-on's own tariff, not the base one
    const addonItem = kind === 'renew' && itemKind === 'addon' ? p.subscriptions.flatMap((s) => s.addons).find((a) => a.id === itemId) : undefined
    const current = tariffs.data?.find((tf) => {
        if (kind !== 'renew') return tf.id === tariffId
        if (itemKind === 'addon') return tf.kind === 'addon' && (addonItem?.tariff_id != null ? tf.id === addonItem.tariff_id : tf.name === addonItem?.tariff)
        return tf.kind === 'base' && (sub?.tariff_id != null ? tf.id === sub.tariff_id : tf.name === sub?.tariff)
    })
    // a lapsed subscription may come back on another tariff, paid as one renewal
    const lapsed = kind === 'renew' && itemKind === 'subscription' && !!sub && !sub.unlimited && isExpired(sub)
    const renewTo = lapsed ? tariffs.data?.find((tf) => tf.id === pickedTariffId && tf.kind === 'base' && tf.id !== current?.id) : undefined
    const tariff = renewTo ?? current
    const periods: Period[] = [
        ...BASE_MONTHS.map((months) => ({ months, days: 0, price: 0 })),
        ...(tariff?.periods ?? []).filter((x) => x.months > 0 || x.days > 0),
    ]
    const terms = [...new Map(periods.map((x) => [`${x.months}:${x.days}`, x])).values()].sort((a, b) => a.months * 30 + a.days - (b.months * 30 + b.days))
    // the term picked on the tariff list (its best saving) is preselected
    const wanted = params.get('term')
    // a term only the previously picked tariff offered falls back to the default
    const curTerm = (chosen && terms.some((x) => key(x) === chosen) ? chosen : null) ?? (wanted && terms.some((x) => key(x) === wanted) ? wanted : '1:0')
    const [months, days] = curTerm.split(':').map(Number)

    let baseRequest: OrderRequest | null = null
    switch (kind) {
        case 'renew':
            if (itemId) baseRequest = { kind, item_kind: itemKind, item_id: itemId, months, days, ...(renewTo && { tariff_id: renewTo.id }) }
            break
        case 'subscribe':
            if (tariffId) baseRequest = { kind, tariff_id: tariffId, months, days }
            break
        case 'addon':
            if (tariffId && subId) baseRequest = { kind, tariff_id: tariffId, item_id: subId, months, days }
            break
        case 'change_tariff':
            if (itemId && tariffId) baseRequest = { kind, item_kind: itemKind, item_id: itemId, tariff_id: tariffId }
            break
        case 'topup':
            if (Number(debouncedAmount) >= 1) baseRequest = { kind, amount: Number(debouncedAmount) }
            break
    }
    // change_tariff is quoted without a mode first; the exchange is a second
    // quote with the shown term pinned
    const baseQuote = useOrderQuote(manual ? null : baseRequest)
    const change = kind === 'change_tariff' ? baseQuote.data?.change : undefined
    const exchangeDays = change?.exchange_days ?? 0
    const exchange = mode === 'exchange' && exchangeDays >= 1
    // a (re-)quote that no longer offers the exchange puts the choice back on the surcharge
    useEffect(() => {
        if (change && exchangeDays < 1) setMode('surcharge')
    }, [change, exchangeDays])
    const exchangeRequest: OrderRequest | null = exchange && baseRequest ? { ...baseRequest, mode: 'exchange', expected_days: exchangeDays } : null
    const exchangeQuote = useOrderQuote(manual ? null : exchangeRequest)
    const request = exchange ? exchangeRequest : baseRequest
    const quote = exchange ? exchangeQuote : baseQuote
    const qErr = quote.error instanceof ApiError ? quote.error : null

    if (down) return <ErrorScreen code="unavailable" onRetry={() => setDown(false)} />
    if (qErr && qErr.status >= 500) return <ErrorScreen code="unavailable" onRetry={() => quote.refetch()} />

    const run = async (fn: () => Promise<void>) => {
        setBusy(true)
        setFailed(null)
        setStale(false)
        try {
            await fn()
        } catch (e) {
            if (!(e instanceof ApiError) || e.status >= 500) {
                setDown(true)
                return
            }
            setFailed(e.code === 'manual_off' ? t('checkout.manual_off') : e.code === 'provider_failed' ? t('checkout.provider_failed') : t('checkout.unavailable'))
        } finally {
            setBusy(false)
        }
    }
    const payBalance = () =>
        run(async () => {
            let id = pendingId
            if (id === null) {
                id = (await createOrder(request!)).order.id
                setPendingId(id)
            }
            const done = await payFromBalance(id)
            setPendingId(null)
            qc.invalidateQueries({ queryKey: ['me'] })
            qc.invalidateQueries({ queryKey: ['orders'] })
            if (done.status === 'failed') {
                if (done.fail_reason === 'exchange_stale') {
                    // the term shrank since it was shown: nothing was charged, ask to re-confirm on a fresh quote
                    setStale(true)
                    baseQuote.refetch()
                    return
                }
                if (done.fail_reason === 'exchange_unavailable') {
                    // nothing was charged; the fresh quote no longer offers the exchange
                    setFailed(t('checkout.unavailable'))
                    baseQuote.refetch()
                    return
                }
                // any other failure may have an unknown outcome: support checks it
                setFailed(t('checkout.failed'))
                return
            }
            haptic()
            navigate('/balance')
        })
    // giving up on a created-but-unpaid balance order cancels it
    const abandon = () =>
        run(async () => {
            if (pendingId !== null) await cancelOrder(pendingId).catch(() => undefined)
            setPendingId(null)
            qc.invalidateQueries({ queryKey: ['orders'] })
            navigate(-1)
        })
    const payManual = () =>
        run(async () => {
            setManual(await createOrder(request!))
            qc.invalidateQueries({ queryKey: ['orders'] })
        })
    // An online provider: the order is created together with its invoice, then the customer pays on the provider's page
    // (Stars: Telegram's own invoice sheet) and finds the result in the history.
    const payProvider = (method: string) =>
        run(async () => {
            const { order } = await createOrder({ ...request!, method })
            const url = order.pay_url!
            const refresh = () => {
                qc.invalidateQueries({ queryKey: ['me'] })
                qc.invalidateQueries({ queryKey: ['orders'] })
            }
            refresh()
            if (method === 'stars' && tg?.openInvoice) {
                tg.openInvoice(url, (status) => {
                    if (status === 'paid') {
                        haptic()
                        refresh()
                        navigate('/balance')
                    }
                })
                return
            }
            openExternal(url)
            navigate('/balance')
        })
    const sendReceipt = () =>
        run(async () => {
            await requestReceipt(manual!.order.id)
            tg?.close()
        })

    const failNote = failed && (
        <Note color="red" icon={<IconAlertTriangle size={18} />}>
            {failed}
        </Note>
    )

    if (manual)
        return (
            <Stack gap="lg">
                <Header subtitle={t('checkout.manual_title')} />
                <Summary title={manual.order.title} toPay={manual.order.to_pay} />
                <Card padding="lg" radius="lg" style={{ boxShadow: 'none' }} withBorder>
                    <Stack gap="sm">
                        <Group justify="space-between" wrap="nowrap">
                            <Group gap="sm" wrap="nowrap">
                                <ThemeIcon radius="xl" size={36} variant="light">
                                    <IconBuildingBank size={20} />
                                </ThemeIcon>
                                <Text fw={600}>{t('checkout.details')}</Text>
                            </Group>
                            <CopyButton timeout={2000} value={manual.details}>
                                {({ copied, copy }) => (
                                    <Button
                                        color={copied ? 'teal' : undefined}
                                        leftSection={copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
                                        onClick={() => {
                                            copy()
                                            haptic()
                                        }}
                                        radius="md"
                                        size="xs"
                                        variant="light"
                                    >
                                        {copied ? t('copied') : t('refs.copy')}
                                    </Button>
                                )}
                            </CopyButton>
                        </Group>
                        <Text className={classes.details} size="sm">{manual.details}</Text>
                    </Stack>
                </Card>
                <Group align="flex-start" gap="sm" wrap="nowrap">
                    <IconInfoCircle color="var(--mantine-color-dimmed)" size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                    <Text c="dimmed" size="sm">{t('checkout.receipt_hint')}</Text>
                </Group>
                {failNote}
                <CtaButton fullWidth leftSection={<IconPaperclip size={20} />} loading={busy} onClick={sendReceipt} size="lg">{t('checkout.send_receipt')}</CtaButton>
                <HelpLink label={t('help.payment_problem')} support={p.support_url} />
            </Stack>
        )

    const q = quote.data
    // what the picked term saves against paying month by month
    const saved = tariff && (kind === 'renew' || kind === 'subscribe' || kind === 'addon')
        ? Math.max(0, regularCost(tariff.monthly_price, months, days) - termCost(tariff.monthly_price, tariff.periods ?? [], months, days))
        : 0
    const locked = pendingId !== null
    const freeChange = kind === 'change_tariff' && !!q && q.price <= 0
    const target = tariffs.data?.find((tf) => tf.id === tariffId)
    const baseTariffs = (tariffs.data ?? []).filter((tf) => tf.kind === 'base')
    const label = (text: string) => <Text fw={600} size="sm">{text}</Text>
    const changeOpts = sub && tariffs.data ? changeOptions(tariffs.data, sub) : []
    // a longer term saving no more than a shorter one is not marked
    const offs = newSavings(
        terms.map((x) => (tariff ? savingPct(regularCost(tariff.monthly_price, x.months, x.days), termCost(tariff.monthly_price, tariff.periods ?? [], x.months, x.days)) : 0)),
    )
    return (
        <Stack gap="lg">
            <Header />
            {kind === 'addon' && !itemId && (
                <Select
                    data={p.subscriptions.map((s) => ({ value: String(s.id), label: s.title }))}
                    disabled={locked}
                    label={label(t('checkout.subscription'))}
                    onChange={(v) => setSubId(num(v))}
                    radius="md"
                    size="md"
                    value={subId ? String(subId) : null}
                />
            )}
            {lapsed && (
                <Select
                    allowDeselect={false}
                    data={baseTariffs.map((tf) => ({ value: String(tf.id), label: tf.name }))}
                    description={renewTo && t('checkout.renew_other')}
                    disabled={locked}
                    label={label(t('sub.tariff'))}
                    onChange={(v) => setTariffId(num(v))}
                    placeholder={sub?.tariff}
                    radius="md"
                    size="md"
                    value={tariff ? String(tariff.id) : null}
                />
            )}
            {kind === 'change_tariff' && sub && (
                <Stack gap={6}>
                    {label(t('checkout.tariff'))}
                    {tariffs.isPending ? (
                        <Skeleton h={64} radius="md" />
                    ) : !tariffs.data ? (
                        <Note color="gray" icon={<IconInfoCircle size={18} />}>{t('checkout.unavailable')}</Note>
                    ) : changeOpts.some((o) => !o.current) ? (
                        changeOpts.map(({ tariff: tf, current: mine }) => (
                            <UnstyledButton
                                aria-pressed={tf.id === tariffId}
                                className={classes.term}
                                data-active={tf.id === tariffId || undefined}
                                disabled={locked || mine}
                                key={tf.id}
                                onClick={() => {
                                    setTariffId(tf.id)
                                    setMode('surcharge')
                                    setStale(false)
                                }}
                            >
                                <Group justify="space-between" wrap="nowrap">
                                    <Text fw={600}>{tf.name}</Text>
                                    <Text c={mine ? 'dimmed' : undefined} fw={mine ? 400 : 600} size="sm">
                                        {mine ? t('checkout.your_plan') : t('checkout.per_month', { sum: fmtMoney(tf.monthly_price) })}
                                    </Text>
                                </Group>
                                {tf.description && <Text c="dimmed" size="sm">{tf.description}</Text>}
                            </UnstyledButton>
                        ))
                    ) : (
                        <Note color="gray" icon={<IconInfoCircle size={18} />}>{t('checkout.change_none')}</Note>
                    )}
                </Stack>
            )}
            {(kind === 'renew' || kind === 'subscribe' || kind === 'addon') && (
                <Stack gap={6}>
                    {label(t('checkout.term'))}
                    <SimpleGrid cols={2} spacing="sm">
                        {terms.map((x, i) => {
                            const price = tariff ? termCost(tariff.monthly_price, tariff.periods ?? [], x.months, x.days) : 0
                            const regular = tariff ? regularCost(tariff.monthly_price, x.months, x.days) : 0
                            const off = offs[i]
                            return (
                                <UnstyledButton
                                    className={classes.term}
                                    data-active={key(x) === curTerm || undefined}
                                    disabled={locked}
                                    key={key(x)}
                                    onClick={() => setChosen(key(x))}
                                >
                                    <Text fw={600}>{term(x, t)}</Text>
                                    {price > 0 && <Text fw={600} size="lg">{fmtMoney(price)}</Text>}
                                    {off > 0 && (
                                        <Group gap={6} wrap="nowrap">
                                            <OldPrice size="sm">{fmtMoney(regular)}</OldPrice>
                                            <Text c="teal" fw={600} size="sm">−{off}%</Text>
                                        </Group>
                                    )}
                                </UnstyledButton>
                            )
                        })}
                    </SimpleGrid>
                </Stack>
            )}
            {kind === 'topup' && (
                <Stack gap={6}>
                    <NumberInput disabled={locked} label={label(t('checkout.amount'))} min={1} onChange={setAmount} radius="md" size="md" suffix={` ${currencySymbol()}`} value={amount} />
                    <Group gap="xs">
                        {QUICK_AMOUNTS.map((v) => (
                            <Button disabled={locked} key={v} onClick={() => setAmount(v)} radius="xl" size="compact-sm" variant={Number(amount) === v ? 'light' : 'default'}>
                                {fmtMoney(v)}
                            </Button>
                        ))}
                    </Group>
                    {monthsCovered(Number(amount) || 0, p.monthly) > 0 && (
                        <Text c="dimmed" size="sm">{t('checkout.topup_covers', { count: monthsCovered(Number(amount) || 0, p.monthly) })}</Text>
                    )}
                </Stack>
            )}
            {qErr && qErr.status < 500 && (
                <Note color="gray" icon={<IconInfoCircle size={18} />}>
                    {qErr.code === 'manual_off' ? t('checkout.manual_off') : t('checkout.unavailable')}
                </Note>
            )}
            {kind === 'change_tariff' && change && (
                <Stack gap="sm">
                    {exchangeDays >= 1 && (
                        <>
                            {label(t('checkout.change_mode'))}
                            {(['surcharge', 'exchange'] as const).map((m) => (
                                <UnstyledButton aria-pressed={mode === m} className={classes.term} data-active={mode === m || undefined} disabled={locked || busy} key={m} onClick={() => { setMode(m); setStale(false) }}>
                                    <Text fw={600} size="sm">
                                        {m === 'exchange'
                                            ? t('checkout.mode_exchange', { date: fmtDate(change.exchange_expire_at ?? null) })
                                            : change.surcharge > 0
                                              ? t('checkout.mode_surcharge', { sum: fmtMoney(change.surcharge), date: fmtDate(change.expire_at ?? null) })
                                              : t('checkout.mode_surcharge_free', { date: fmtDate(change.expire_at ?? null) })}
                                    </Text>
                                </UnstyledButton>
                            ))}
                        </>
                    )}
                    <ChangeDetails change={change} exchange={exchange} sub={sub} target={target} />
                </Stack>
            )}
            {stale && (
                <Note color="yellow" icon={<IconInfoCircle size={18} />}>
                    {t('checkout.stale_quote')}
                </Note>
            )}
            {!q && request && quote.isPending && <Skeleton height={190} radius="lg" />}
            {q && (
                <>
                    {q.from_balance > 0 && q.to_pay <= 0 ? (
                        <Summary label={t('checkout.balance_covers')} title={q.title} toPay={q.from_balance}>
                            <BalanceNote fromBalance={q.from_balance} p={p} price={q.price} />
                        </Summary>
                    ) : (
                        <Summary title={q.title} toPay={q.to_pay}>
                            <Stack className={classes.lines} gap={6}>
                                <Row label={t('checkout.price')} value={q.price} />
                                {q.from_balance > 0 && <Row color="teal" label={t('checkout.from_balance')} value={-q.from_balance} />}
                            </Stack>
                            {kind !== 'topup' && p.balance > 0 && <BalanceNote fromBalance={q.from_balance} p={p} price={q.price} />}
                        </Summary>
                    )}
                    {saved >= 0.01 && (
                        <Note color="teal" icon={<IconDiscount2 size={20} />}>
                            <Text fw={500}>{t('checkout.saving', { sum: fmtMoney(saved) })}</Text>
                        </Note>
                    )}
                    {locked && (
                        <Note color="yellow" icon={<IconClockHour4 size={18} />}>
                            {t('checkout.pending')}
                        </Note>
                    )}
                    {failNote}
                    {q.methods.length === 0 && (
                        <Note color="gray" icon={<IconInfoCircle size={18} />}>
                            {t('checkout.manual_off')}
                        </Note>
                    )}
                    {q.methods.length > 0 && (
                        <Stack gap="sm">
                            {!freeChange && label(t('checkout.method'))}
                            {q.methods.includes('balance') && (
                                <CtaButton fullWidth leftSection={<IconWallet size={20} />} disabled={settling} loading={busy} onClick={payBalance} size="lg">
                                    {freeChange ? t('checkout.change_plan') : t('checkout.pay_balance')}
                                </CtaButton>
                            )}
                            {q.methods.includes('manual') && !locked && !(freeChange && q.methods.includes('balance')) && (
                                <Button
                                    disabled={settling || (busy && q.methods.includes('balance'))}
                                    loading={busy && !q.methods.includes('balance')}
                                    fullWidth
                                    leftSection={<IconBuildingBank size={20} />}
                                    onClick={payManual}
                                    radius="xl"
                                    size="lg"
                                    variant={q.methods.includes('balance') ? 'light' : 'filled'}
                                >
                                    {t('checkout.pay_manual')}
                                </Button>
                            )}
                            {q.methods.includes('manual') && !locked && !freeChange && (
                                <Text c="dimmed" size="sm">{t('checkout.manual_steps')}</Text>
                            )}
                            {q.methods
                                .filter((m) => m !== 'balance' && m !== 'manual' && !(freeChange && q.methods.includes('balance')))
                                .map((m) => (
                                    <Button
                                        disabled={settling || locked}
                                        fullWidth
                                        key={m}
                                        leftSection={<IconCreditCard size={20} />}
                                        loading={busy}
                                        onClick={() => payProvider(m)}
                                        radius="xl"
                                        size="lg"
                                        variant="light"
                                    >
                                        {q.titles?.[m] ?? m}
                                    </Button>
                                ))}
                            {locked && (
                                <Button color="gray" disabled={busy} fullWidth onClick={abandon} radius="xl" variant="subtle">
                                    {t('orders.cancel')}
                                </Button>
                            )}
                        </Stack>
                    )}
                </>
            )}
        </Stack>
    )
}
