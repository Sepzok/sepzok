/**
 * Sepzok platform example: split light-app files (not one giant HTML)
 * Source of truth for Agent tool read_platform_example id=light-app-files
 *
 * Host inlines workspace CSS/JS into about:srcdoc. Relative
 * ./styles.css and ./main.js work. ESM import/export does not.
 * One write_file of a whole page is what gets truncated.
 * Split first. append=true only continues a file already started.
 *
 * index.html — markup + links only:
 *   <link rel="stylesheet" href="./styles.css" />
 *   <script src="./main.js"></script>
 * styles.css — rules only
 * main.js — classic script, same-document globals
 * More modules: store.js / ui.js, same globals.
 * Do not dump CSS/JS into one index.html unless the page is
 * short enough to land in a single write.
 */

function byId(id) {
  return document.getElementById(id)
}

function boot() {
  var title = byId('title')
  if (title) title.textContent = 'Log an expense'
}

document.addEventListener('DOMContentLoaded', boot)
