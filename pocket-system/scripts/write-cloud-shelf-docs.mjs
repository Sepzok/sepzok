#!/usr/bin/env node
/**
 * Write docs/official-apps/<id>.md for commercial cloud-shelf templates.
 * Safe to re-run: overwrites only ids listed below.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(root, 'docs/official-apps')

const APPS = [
  ['water-sip', '一口水', 'healthNews', '按杯记喝水，今日进度与近七日。', 'Glacier 融水色杯格'],
  ['habit-dots', '点阵习惯', 'productivity', '每日点亮习惯格，连续与本月点阵。', 'Graphite 坐标纸'],
  ['countdown-board', '倒数日', 'journalLife', '重要日子倒数与已经过了几天。', '日历朱红数字'],
  ['packing-kit', '出行匣', 'journalLife', '出行清单分袋勾选，模板可复用。', '卡其旅行牌'],
  ['recipe-box', '家常匣', 'journalLife', '家常菜谱卡片：食材、步骤与收藏。', '厨房铜与麦色'],
  ['tip-split', '聚餐分账', 'productivity', '人数、税额与小费，人均与抹零。', 'Guest Check 亚麻铜'],
  ['focus-timer', '一颗番茄', 'productivity', '专注/休息轮次与今日颗数。', 'Pomodoro Paper'],
  ['plant-care', '绿植日历', 'journalLife', '浇水间隔与下次浇水日。', '植物灰绿'],
  ['gift-notes', '送礼备忘', 'journalLife', '对象、日子与心意备忘。', '包装纸朱红'],
  ['color-cards', '配色卡', 'journalLife', '为一条素材备四色卡，可复制色值。', '工作室白底色板'],
  ['caption-strip', '字幕条', 'journalLife', '为录屏备一句字幕与样式预览。', '胶片齿孔浅底'],
  ['breath-box', '呼吸方', 'healthNews', '四方呼吸计时，一轮吸-停-呼-停。', ' mist 石板蓝'],
  ['grocery-run', '买菜单', 'journalLife', '按摊位勾选采购。', '菜场小票'],
  ['movie-pick', '今晚看', 'journalLife', '从自己的片单里抽出一部。', '票根酒红'],
  ['stretch-desk', '工位拉伸', 'healthNews', '坐姿伸展一轮，今日完成次数。', '亚麻苔绿'],
  ['snake-lane', '贪吃蛇', 'lightGames', '滑动转向吃点，撞墙即止。', 'Arcade Mint'],
  ['word-guess', '五字猜', 'lightGames', '四字成语，五次机会。', 'Crossword Navy'],
  ['mines-grid', '扫雷格', 'boardGames', '揭格标雷，难度与本地最佳用时。', 'Blueprint'],
  ['slide-fifteen', '移格十五', 'boardGames', '十五数码滑块。', '橡木拼图'],
  ['connect-four', '四子棋', 'boardGames', '七列四连，人机或双人同机。', '珊瑚/青绿棋子'],
  ['match-three', '三消果', 'lightGames', '相邻交换三消。', '果园色块'],
  ['piano-tap', '节奏点', 'lightGames', '下落节拍点按。', '象牙琴键'],
  ['solitaire-klondike', '纸牌接龙', 'boardGames', '经典 Klondike 接龙。', '浅底毡面牌桌'],
  ['tetris-drop', '方块落', 'lightGames', '七种方块下落消除。', '构成主义色块'],
  ['idiom-chain', '成语接龙', 'parentLearn', '家长陪学成语接尾。', '宣纸朱红'],
  ['sudoku-nine', '数独九宫', 'boardGames', '九宫填数与笔记。', '冷色数独纸'],
  ['reversi-local', '黑白棋', 'boardGames', '八路翻转，人机或双人同机。', '桐木棋盘'],
]

for (const [id, name, domain, value, theme] of APPS) {
  const body = `# ${name}（\`${id}\`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | \`${id}\` |
| name | ${name} |
| kind | \`app\` |
| tier | \`standard\` |
| source | \`cloud\` |
| domain | \`${domain}\` |
| status | \`ready\` |
| version | \`1.0.0\` |
| packageSlug | \`${id}\` |
| packageKey | \`—\` |
| platformExampleIds | — |
| heavy | \`false\` |

## 2. 用户价值

${value}复制后本机可用，官方模板层不落用户业务数据。

## 3. 范围与非目标

- **范围内**：单页本地主路径、空态、前缀存储、触控安全区。
- **非目标**：联机、账号同步、广告、商店内购。

## 4. 依赖宿主 API / 权限 / 网关

- 本地 \`pocket-${id}-*\`；无网关、无密钥。

## 5. 文件结构

\`index.html\` / \`styles.css\` / \`main.js\`

## 6. 复制后行为与 storage 约定

- 官方模板层不落用户业务数据
- 复制件：新 appId、前缀 localStorage
- 预览：ephemeral

## 7. 验收清单

- [x] 主路径可完成
- [x] 移动端安全区 / 触控 ≥44px
- [x] 保存失败诚实 toast
- [x] 官方预览不落库
- [x] 浅色主题；无 emoji 产品 UI；无裸 select
- [x] ${theme}

## 8. Studio Agent 参考要点

- 短单页本地工具/游戏；勿把整包塞进 system prompt。

## 9. 已知缺口 / 下一优化点

- 无云同步（有意）

## 10. 实现波次与 changelog

- **波次**：线上商业架
- **changelog**：1.0.0 初版
`
  fs.writeFileSync(path.join(outDir, `${id}.md`), body)
}

console.log(`wrote ${APPS.length} cloud-shelf docs`)
