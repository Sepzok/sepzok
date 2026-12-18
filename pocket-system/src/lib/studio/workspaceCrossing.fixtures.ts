/** Fixture A: two unique long bodies (text + data URL). */
export const FIXTURE_A = {
  'index.html':
    '<!doctype html><title>heap-copy-a</title><!-- HEAPCOPY_A_TEXT_' +
    'α'.repeat(800) +
    ' -->',
  'assets/photo.bin':
    'data:image/png;base64,' + 'HEAPCOPY_A_BIN_'.repeat(80),
} as const

/** Fixture B: subdirectory + non-index entry. */
export const FIXTURE_B = {
  'pages/home.html':
    '<!doctype html><title>heap-copy-b</title><!-- HEAPCOPY_B_TEXT_' +
    'β'.repeat(800) +
    ' -->',
  'media/cover.bin':
    'data:image/jpeg;base64,' + 'HEAPCOPY_B_BIN_'.repeat(80),
} as const
