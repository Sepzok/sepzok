# 道具工坊（`webgl-model-studio`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | `webgl-model-studio` |
| name | 道具工坊 |
| kind | `app` |
| tier | `standard` |
| source | `cloud` |
| domain | `heavy3d` |
| status | `ready` |
| version | `1.0.0` |
| packageSlug | `webgl-model-studio` |
| packageKey | `—` |
| platformExampleIds | `webgl-starter-assets`, `share-send` |
| heavy | `true` |

## 2. 用户价值

用方块 / 球 / 柱等积木搭低模道具，调颜色与金属度，导出 glTF Binary（`.glb`）或 OBJ，给其他 Sepzok 游戏或外部引擎当 3D 资源（须打开立体游戏；Three 已内联）。

## 3. 范围与非目标

- **范围内**：积木堆叠；点选与列表选中；位移 / 旋转 / 缩放；颜色与粗糙 / 金属；复制删除；网格吸附；快捷木箱 / 金币 / 石柱 / 路灯 / 树；草稿 localStorage；导出 glTF / OBJ；有桥则 `pocket.share.send`。
- **非目标**：布尔运算、雕刻、UV 展开、骨骼动画、引擎级建模器。

## 4. 依赖宿主 API / 权限 / 网关

- platform-examples: `webgl-starter-assets`, `share-send`
- `set_meta` preferredOrientation landscape（复制件）
- 分享仅 RunView / 安装版可用；预览走下载

## 5. 文件结构

`index.html` / `styles.css` / `main.js` + `lib/three.min.js` / `starterAssets.js` / `prettyPipeline.js` / `modelExport.js`

## 6. 复制后行为与 storage 约定

- 官方模板层不落用户业务数据
- 复制件：`localStorage` 键 `pocket-webgl-model-studio-v1`（积木列表 / 选中 / 吸附）
- 预览：ephemeral，退出丢弃

## 7. 验收清单

- [ ] 添加形状与快捷道具后场景出现网格
- [ ] 列表或点选可改变换 / 材质
- [ ] 导出 `.glb` 能被 GLTFLoader 或其他引擎打开
- [ ] 自定义滑条 / 芯片，无原生 range/select
- [ ] 折叠块箭头位置不跳

## 8. Studio Agent 参考要点

分享走 `read_platform_example`：`share-send`。场景环境参考 `webgl-starter-assets`。完整工坊以本官方模板为准。

## 9. 已知缺口 / 下一优化点

无布尔 / 镜像 / 多选。glTF 只带基础色与金属粗糙，不含贴图。

## 10. 实现波次与 changelog

- 波次：素材创作 · 低模道具
- changelog：v1.0.0 初版
