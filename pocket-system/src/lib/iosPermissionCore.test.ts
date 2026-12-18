import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { it } from 'node:test'

it('iOS omits location and uses the unsupported permission response without linking Core Location', () => {
  const core = readFileSync('apps/ios-shell/Sepzok/Host/PermissionCore.swift', 'utf8')
  assert.doesNotMatch(core, /CoreLocation|CLLocationManager|requestWhenInUseAuthorization|"location"/)
  assert.match(core, /default:\s*return \["group": group, "status": "unsupported", "permissions": \[\]\]/)
  assert.match(core, /default:\s*emit\(group: group, status: "unsupported"\)/)
})
