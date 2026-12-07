import type { OrderRequest } from '../src/types'
import { defaultDevices, devices, orders, profile, quote, tariffs } from './fixtures'

// Devices unlinked since the page was loaded.
const removed = new Set<string>()

export async function mockApi(req: Request): Promise<Response> {
    const path = new URL(req.url).pathname.replace(/^\/api\//, '')
    const scenario = /scenario=([\w-]+)/.exec(req.headers.get('cookie') ?? '')?.[1] ?? 'single'
    if (path === 'me') {
        removed.clear()
        return Response.json(profile(scenario))
    }
    if (path === 'tariffs') return Response.json(tariffs)
    if (path === 'orders') return Response.json({ orders, total: orders.length })
    if (path === 'orders/quote') return Response.json(quote(scenario, (await req.json()) as OrderRequest))
    if (/^subscriptions\/\d+\/devices/.test(path)) {
        if (scenario === 'unavailable') return Response.json({ code: 'devices_unavailable' }, { status: 409 })
        if (path.endsWith('/delete')) {
            if (scenario === 'fail-remove') return Response.json({ code: 'unavailable' }, { status: 503 })
            removed.add(((await req.json()) as { hwid: string }).hwid)
            return new Response(null, { status: 204 })
        }
        return Response.json((devices[scenario] ?? defaultDevices).filter((d) => !removed.has(d.hwid)))
    }
    return Response.json({ code: 'not_found' }, { status: 404 })
}
