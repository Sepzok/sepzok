# Sepzok 2D Actor（`.p2a`）格式 · Level A + B

自研 2D 角色资产格式。**不兼容** Cubism / Live2D / `.moc3`。

| 字段 | 值 |
|---|---|
| format | `zaoget-2d-actor` |
| version | `1` |
| meshLevel | `none`（Level A 骨层 rig）· `grid`（Level B 网格蒙皮） |

## 包结构

```text
hero.p2a/   （或 zip）
├── manifest.json
├── rig.json
├── params.json
├── motions/
│   ├── idle.p2m
│   └── tap.p2m
├── hitareas.json
└── textures/
    ├── body.png
    └── head.png
```

## manifest.json

```json
{
  "format": "zaoget-2d-actor",
  "version": 1,
  "name": "Demo Hero",
  "meshLevel": "none",
  "canvas": { "width": 512, "height": 512 }
}
```

Level B 将 `meshLevel` 设为 `grid`，并在 `rig.parts[]` 上为需要软变形的 part 增加 `mesh`。

## rig.json

```json
{
  "bones": [
    { "id": "root", "parent": null, "x": 0, "y": 0, "rotation": 0 },
    { "id": "body", "parent": "root", "x": 0, "y": -40, "rotation": 0 }
  ],
  "parts": [
    {
      "id": "body",
      "bone": "body",
      "texture": "textures/body.png",
      "width": 120,
      "height": 160,
      "originX": 0.5,
      "originY": 0.5,
      "depth": 0
    }
  ]
}
```

- `parts[].depth`：越大越靠前（绘制顺序）。
- `originX/Y`：0..1，贴图锚点。
- `parts[].cutout`：可选。贴图归一化多边形 `[[u,v], …]`（3..24 点，v=0 为贴图顶）。有则按此轮廓剖分绘制，不再用整块矩形。启用 `mesh` 时仍用规则格顶点，但只保留与轮廓相交的格子；刷权重也只落在轮廓内的顶点。

### Level B：`part.mesh`

```json
{
  "id": "head",
  "bone": "head",
  "texture": "textures/head.png",
  "width": 96,
  "height": 96,
  "originX": 0.5,
  "originY": 0.5,
  "depth": 2,
  "mesh": {
    "cols": 6,
    "rows": 6,
    "weights": [
      [{ "bone": "head", "w": 1 }],
      [{ "bone": "head", "w": 0.62 }, { "bone": "body", "w": 0.38 }]
    ]
  }
}
```

- `mesh.cols` / `mesh.rows`：1..32，细分 `(cols+1)×(rows+1)` 顶点。
- 也可写自由网格：`verts` + `indices` + `uvs` + `weights`。规则格只是生成 verts 的一种输入。
- 省略 `weights` 时，该 part 全部顶点 100% 绑定 `part.bone`。
- `weights` 为顶点数组，长度须等于顶点数；每项为 `[{ bone, w }, …]`，运行时按权重归一化做 CPU 线性蒙皮。
- 未带 `mesh` 的 part 仍为骨层平面，可与蒙皮 part 混用。
- `parts[].clip`：`{ "mask": "<partId>" }`，只显示与遮罩轮廓相交的区域。

## params.json

```json
{
  "gazeH": {
    "min": -30,
    "max": 30,
    "default": 0,
    "role": "lookX",
    "bind": [{ "bone": "neck", "prop": "rotation.z", "scale": 1 }],
    "keyforms": [
      { "value": -1, "bones": { "neck": { "rotation": -20 } } },
      { "value": 1, "bones": { "neck": { "rotation": 20 } } }
    ]
  }
}
```

- `role`：`lookX` / `lookY` / `mouth`。视线只驱动带这些 role 的参数，不认参数名。
- `keyforms`：参数轴上的骨/顶点/`deformers.{id}.points` 关键形态，中间线性插值。多个参数改同一变形器时，相对单位格叠加。
- `prop` 支持：`x` · `y` · `rotation.z` · `scale.x` · `scale.y`

## 可选块（缺省即无，旧包仍能播）

- `expressions[]`：`{ id, fade, params: { [paramId]: value } }`，叠在动作上。
- `physics.groups[]`：输入（参数或骨）→ 节点链（刚度、长度、阻尼）→ 写回骨或参数；步进取固定 `dt`。
- `lip.visemes`：`{ [id]: { [paramId]: value } }`。可选 `lip.map`：识别字/词 → viseme id。运行库 `setViseme` / `applySpeech`；有 `pocket.speech.listen` 时可 `bindSpeech`，没有语音也不挡制作。
- `deformers[]`：`warp` / `rotate`，子部件顶点经变形器再进蒙皮。
- `manifest.tapRole`：点角色时播的动作名。默认循环动作是第一条 `loop: true` 的动作。

## motions/*.p2m

```json
{
  "format": "pocket-2d-motion",
  "version": 1,
  "label": "晃",
  "duration": 2,
  "loop": true,
  "tracks": [
    { "target": "param", "id": "gazeH", "keys": [[0, 0], [1, 8], [2, 0]] },
    { "target": "bone", "id": "body", "prop": "y", "keys": [[0, 0], [1, 4], [2, 0]] }
  ]
}
```

## hitareas.json

```json
{
  "areas": [
    { "id": "head", "part": "head" },
    { "id": "body", "part": "body" }
  ]
}
```

grid part 的 `hitTest` 使用蒙皮后顶点 AABB。

## 运行时

- Kit id：`actor2d-core`
- 全局：`PocketActor2D` · `PocketActor2DPose`
- `ensure_asset_module({ id: 'actor2d-core' })` → `lib/actor2dCore.js`（内含 pose 求值器）
- 无画布求值：`PocketActor2DPose.evaluate(bundle, input)`
- 播放：`create` · `listMotions` · `firstLoopingMotion` · `playMotion` · `lookAt` · `setExpression` · `setViseme` · `applySpeech` · `bindSpeech` · `tickPhysics` · `hitTest` · `destroy`
- 内置样例：`demo.hero` · `demo.hero.grid` · `demo.anime.breath`

---

# 验收（以 harness fixture 为准）

门闸是 [`src/lib/presets/actor2d-harness/`](../../src/lib/presets/actor2d-harness/)：fixture 自己声明 bundle 与 `cases[]`，运行器按 fixture 写的 path / expect 验。

```bash
node --import ./scripts/register-ts-resolve.mjs --experimental-strip-types --test src/lib/presets/actor2dHarness.test.ts
```

运行器**禁止**把固定动作名、参数名、样例 id 写成断言常量。样板仍可当普通 fixture 内容。

覆盖：动作采样、role 视线、关键形态、表情叠加、物理固定 dt、口型 viseme、裁切/变形器/自由网格。

官方播放器 / 工坊的安装版勾选见各自文档；格式对错以本 harness 为准。

---

# 工坊与播放器（安装版补充）

格式对错以 harness 为准。安装版只补用户能看见的：

- 发现页能打开 **2D 角色播放器** / **2D 角色工坊**（`source: cloud`，须已登录线上服务）
- 播放器默认播第一条循环动作；切换动作走包内动作表；拖一拖会看过来（包里有 lookX/lookY role）；点一下有反馈
- 工坊能导入图层、绑骨、刷网格、做动作/参数/表情/物理/口型/变形，再导出 `.p2a.json`
- 草稿键 `pocket-actor2d-studio-v2`（兼容读取 v1）
- Agent：`read_platform_example` id=`actor2d-starter` / `actor2d-studio`
