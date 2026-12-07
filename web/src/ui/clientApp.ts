// clientApp: "Happ/3.2.1/ios CFNetwork/…" → "Happ 3.2.1". An agent in another
// shape is shown as it is: it still tells two devices apart.
export function clientApp(userAgent: string) {
    const ua = userAgent.trim()
    const m = /^([^/]+)\/v?(\d[\w.-]*)/.exec(ua)
    return m ? `${m[1]} ${m[2]}` : ua
}
