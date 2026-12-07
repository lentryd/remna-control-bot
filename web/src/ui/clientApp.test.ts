import { expect, test } from 'bun:test'

import { deviceLine } from './clientApp'

const d = { platform: 'iOS', os_version: '18.1', device_model: 'iPhone 15 Pro', user_agent: 'Happ/3.2.1/ios CFNetwork' }

test('app and system on one line', () => {
    expect(deviceLine(d)).toBe('Happ 3.2.1 · iOS 18.1')
})
test('no app known', () => {
    expect(deviceLine({ ...d, user_agent: '' })).toBe('iOS 18.1')
})
test('platform already the name', () => {
    expect(deviceLine({ ...d, device_model: '', user_agent: '' })).toBe('18.1')
})
