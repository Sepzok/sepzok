# 棱光峡谷（webgl-moba）

| 字段 | 值 |
|---|---|
| source | `cloud` |

商业级轻应用 **MOBA 上限示例**：三路推塔、兵线、防御塔/主晶顺序、四技能英雄、泉水军械库、本地人机。须 Studio「立体游戏」。

## 玩法

- 摧毁敌方主晶获胜；己方主晶失守则败
- 外塔 → 内塔 → 主晶；不可越塔强拆
- 左摇杆移动；A 普攻；QWER 技能；B 军械库（泉水可购）
- 30s 兵线；金币/经验/升级；战绩存 `pocket.webgl-scene-moba.stats`

## 技术

- 包：`webgl-scene-moba`（Three + starterAssets + prettyPipeline + sfxAssets + characterKit 内联）
- Meta：`preferredOrientation: landscape`，`themeColor: #141815`，`colorScheme: dark`
- 宿主：`pocket.device.keepAwake` / `vibrate`（手势后）；无联机匹配
- Agent 短参考：`read_platform_example` → `webgl-moba-loop`

## 美术

森墨底（`#121612`）+ 珊瑚/薄荷/琥珀点缀，对齐细腻 HUD（玻璃条、证据行、胜负卡）。

进阶打磨：court 天空盒/IBL、草地法线贴图、棱光花瓣、精细塔/主晶与泉水柱、英雄肩甲刃光环、技能咏唱条、冷却锥形环、受击闪白、镜头震动与 FOV 冲击、渐变小地图。

## 已知边界

- 2v2 人机，非完整 5v5 / 无排位匹配
- 程序化低多边形单位，非蒙皮英雄动画主路径
- 分享包体积受 4MB 与 srcdoc 内联约束
