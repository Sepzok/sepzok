/**
 * Sepzok platform example: light-app tests (Agent tool run_tests)
 * Source of truth for read_platform_example id=light-app-tests
 *
 * Convention:
 * - tests/ui.js — UI (entry app + pocketTest DOM/screenshot)
 * - tests/unit.js — logic; header // @pocket-test-include: lib/foo.js
 * - tests/capability.fixtures.json — stub capability replies
 *
 * Gates: first version from a blank starter — check_preview then finish.
 * After the app is already usable, tests/ui.js must walk the main path
 * (click / fill / expectText, not only expectVisible) and run_tests must pass.
 * Screenshots → tool multimodal for the model to inspect (no pixel baseline).
 *
 * Not interact_preview: that tool is ad-hoc probing in a hidden sandbox.
 * It does not land tests, does not satisfy finish, and must not replace run_tests.
 * Order when the app is already usable:
 *   write/update tests/ui.js → run_tests → finish.
 * If run_tests fails and the page is unclear, use interact_preview (snapshot first)
 * for a few steps, then fix the app/tests and run_tests again.
 *
 * Copy the blocks below into the named files (classic scripts).
 */

/* ===== tests/ui.js =====
pocketTest.run(async function () {
  pocketTest.expectVisible('#app')
  pocketTest.click('#start')
  pocketTest.expectText('#status', 'Ready')
  await pocketTest.screenshot('home')
  if (typeof sepzok !== 'undefined' && sepzok.capability) {
    await sepzok.capability.invoke('demo', 'ping', {})
    pocketTest.expectInvoked({ connectionId: 'demo', name: 'ping', times: 1 })
  }
})
===== */

/* ===== tests/unit.js =====
// @pocket-test-include: lib/score.js
pocketTest.run(function () {
  pocketTest.test('score adds', function () {
    pocketTest.assert.equal(addScore(1, 2), 3)
  })
})
===== */

/* ===== tests/capability.fixtures.json =====
{
  "fixtures": [
    { "connectionId": "demo", "name": "ping", "result": { "ok": true } },
    {
      "connectionId": "sepzok-llm",
      "name": "chat_completions",
      "stream": { "deltas": ["Hello"], "doneText": "Hello" }
    }
  ]
}
===== */

function lightAppTestsHint() {
  return 'write tests/* then run_tests (finish gate); interact_preview only diagnoses'
}
void lightAppTestsHint
