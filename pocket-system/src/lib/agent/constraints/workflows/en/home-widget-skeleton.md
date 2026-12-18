# Home card: write the file, then declare

1. Confirm the user wants a **home dashboard card** (pinned in a home cell), not an app-list one-line summary (`list-preview`), and not app-list quick actions (`home-quick-actions`).
2. Immediately `read_platform_example` id=`home-widget` (no list first).
3. **First** `write_file widget.html`, using `widgetHtml()` from the example as the skeleton: `html,body` use `height:100%`; must `overflow-x:hidden`; never `100vh` / `100dvh` / `mobile-safe-layout`.
4. Only after the entry file exists in the workspace, `set_meta({ homeWidget: { entry: 'widget.html', size: 's' } })`. `size` may also be `m` (full-width short card) or `l` (full-width tall card). **Never declare first, then write the file.**
5. Taps on empty space open the full app (host); buttons inside the card `stopPropagation` themselves.
6. Collect feedback only after `check_preview` passes. Clear with `set_meta({ homeWidget: null })`.
