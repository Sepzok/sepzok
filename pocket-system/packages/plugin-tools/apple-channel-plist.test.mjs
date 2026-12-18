import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applyApple } from './lib/apple-outputs.mjs'
import { renderIosXcconfig } from './lib/apple-render-xcode.mjs'

test('app targets use the channel plist from xcconfig and keep the kernel plist separate', () => {
  const { pbx, fullPbx, files, iosPlist } = applyApple()
  for (const project of [pbx, fullPbx]) {
    const configs = [...project.matchAll(/baseConfigurationReference = \w+ \/\* ([^ ]+\.(?:debug|release)\.xcconfig) \*\/;\s*buildSettings = \{([^}]+)\}/g)]
    assert.ok(configs.length > 0)
    for (const [, name, settings] of configs) {
      if (name.startsWith('kernel.')) {
        assert.match(settings, /\bINFOPLIST_FILE = Sepzok\/Info\.plist;/)
        continue
      }
      assert.doesNotMatch(settings, /\bINFOPLIST_FILE\s*=/, name)
      const xc = files.find(f => f.path.endsWith('/' + name))
      assert.ok(xc?.contents.includes('/' + name.replace(/\.(debug|release)\.xcconfig$/, '-Info.plist')), name)
    }
  }
  for (const variant of ['debug', 'release']) {
    assert.match(renderIosXcconfig({ id: 'ios-example' }, variant), /INFOPLIST_FILE = \$\(PROJECT_DIR\)\/Sepzok\/Info\.plist/)
  }
  assert.match(iosPlist, /<key>UILaunchScreen<\/key>\s*<dict\/>/)
  assert.doesNotMatch(iosPlist, /UILaunchStoryboardName/)
  assert.match(iosPlist, /<key>LSSupportsOpeningDocumentsInPlace<\/key>\s*<false\/>/)
})
