// clientApp: "Happ/3.2.1/ios CFNetwork/…" → "Happ 3.2.1". An agent in another
// shape is shown as it is: it still tells two devices apart.
export function clientApp(userAgent: string) {
    const ua = userAgent.trim()
    const m = /^([^/]+)\/v?(\d[\w.-]*)/.exec(ua)
    return m ? `${m[1]} ${m[2]}` : ua
}

// "Happ 3.2.1 · iOS 18.1": the app and the system, under a device's name. The
// platform is left out when it already is the name (no model known).
export function deviceLine(d: { platform: string; os_version: string; device_model: string; user_agent: string }) {
    const system = [d.device_model ? d.platform : '', d.os_version].filter(Boolean).join(' ')
    return [clientApp(d.user_agent), system].filter(Boolean).join(' · ')
}
