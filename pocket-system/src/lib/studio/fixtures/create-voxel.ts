import type { CreateReplayFixture } from '../createReplayTypes.ts'

const OVERLAY_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>宫殿小岛</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <p id="island-hud">宫殿小岛</p>
  <script src="./main.js"></script>
</body>
</html>
`

const OVERLAY_CSS = `html, body {
  margin: 0;
  background: transparent;
  color: #1a2230;
  font-family: system-ui, "PingFang SC", sans-serif;
  pointer-events: none;
}
#island-hud {
  position: absolute;
  left: 12px;
  top: 12px;
  margin: 0;
  padding: 8px 12px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.88);
  font-size: 0.9rem;
}
`

const OVERLAY_JS = `(function () {
  var tries = 0
  function place() {
    if (
      typeof sepzok === 'undefined' ||
      !sepzok.voxel ||
      typeof sepzok.voxel.current !== 'function'
    ) {
      tries += 1
      if (tries < 20) window.setTimeout(place, 250)
      return
    }
    sepzok.voxel
      .current()
      .then(function (world) {
        return world.placeStamp({
          kind: 'tree',
          style: 'oak',
          origin: { x: 4, z: 4 },
          facing: 'north',
        }).then(function () {
          return world.lookAt({ origin: { x: 4, y: 6, z: 4 } })
        })
      })
      .catch(function () {
        tries += 1
        if (tries < 20) window.setTimeout(place, 250)
      })
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', place)
  } else {
    place()
  }
})()
`

const WRITE_ISLAND = [
  { name: 'read_file', arguments: { path: 'index.html' } },
  { name: 'read_file', arguments: { path: 'styles.css' } },
  { name: 'read_file', arguments: { path: 'main.js' } },
  {
    name: 'set_meta',
    arguments: {
      requestedCapabilities: [
        {
          connectionId: 'sepzok-voxel',
          capabilities: ['world'],
          description: '方块世界',
        },
      ],
    },
  },
  { name: 'write_file', path: 'index.html', contents: OVERLAY_HTML },
  { name: 'write_file', path: 'styles.css', contents: OVERLAY_CSS },
  { name: 'write_file', path: 'main.js', contents: OVERLAY_JS },
  {
    name: 'update_create_plan',
    arguments: {
      name: '宫殿小岛',
      icon: { id: 'home', color: '#f0f5f2', background: '#0f766e' },
      items: [{ id: 'i1', label: '能走上去看风景', status: 'done' }],
    },
  },
  { name: 'check_preview' },
  { name: 'finish' },
]

export const CREATE_VOXEL_FIXTURE: CreateReplayFixture = {
  id: 'voxel-v1',
  entry: 'empty-brief',
  brief: {
    prompt: '做一个宫殿小岛的方块世界，能走上去看风景',
    form: 'app',
    surface: 'light',
  },
  noTools: {
    intent: { id: 'brief' },
    ideas: [{ title: '宫殿小岛', goal: '能走上去看风景' }],
    brief: {
      recap: '对照后开始制作',
      followUps: [],
      minutes: 3,
    },
  },
  plan: { completions: [{ tools: WRITE_ISLAND }] },
  layout: { completions: [{ tools: WRITE_ISLAND }] },
  layoutIterate: { completions: [] },
  fill: { completions: [{ tools: WRITE_ISLAND }] },
  fillIterate: { completions: [] },
}
