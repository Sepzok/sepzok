# Studio 多任务挂起 — 产品策略（已落地）

Studio 可同时保留多个 live session（Agent 在跑 / 在等用户 / 待 continue）。默认软上限 **3**，超出前弹确认。

## Live 上限确认（三处 gate）

| 时机 | `reason` | `projected` 含义 | 用户取消 |
|------|----------|------------------|----------|
| Studio 内切到另一应用 | `open` | 切换后同时 live 的 session 总数 | 不切换，留在当前 Studio |
| 返回 / 去设置等（park live） | `park` | park 后 **live 且挂起** 的数量 | 见下节（显式路径） |
| 启动 Agent（第 4 个 live） | `run` | 启动后同时 live 的 session 总数 | 不启动，保持 idle |

文案：`studio.liveLimit.bodyOpen` / `bodyPark` / `bodyRun`。

## 取消 park：已选方案

### A. 显式离开（`onBack`、去设置 / Quoin / Play、创建引导切走）

- API：`parkStudioSessionExplicit` / `parkIfLiveElseDropSessionExplicit`
- **取消 → 不 park、不导航**，留在当前 Studio

### B. 系统 reconcile（底栏 / 路由已离开 Studio 视图）

- API：`parkStudioSessionReconcile`（`AppRouter` effect）
- **已选 B1：取消 → `dropSession`，abort Agent**
- 策略函数：`shouldDropStudioSessionOnParkCancel('reconcile')`

若后续要强保后台：改为 B2（reconcile 强制 park、去掉 reconcile 路径确认），需单独产品变更。

## 代码锚点

| 职责 | 位置 |
|------|------|
| Gate 纯函数 | `src/lib/studio/session.ts` → `resolveStudioLiveLimitGate` |
| 取消策略 | `shouldDropStudioSessionOnParkCancel` |
| 确认 UI | `src/components/StudioLiveLimitHost.tsx` |
| 显式 park | `useStudioLauncher` → `parkStudioSessionExplicit` |
| Reconcile park | `useStudioLauncher` → `parkStudioSessionReconcile` |
| 写 `parked: true` | `applyParkSessionState`（显式/reconcile 共用） |
| 挂起覆盖层 | 一只包包 + 任务列表（`StudioParkedOverlayHost` / `leadParkedOverlaySession`） |
| 切换应用 park | `reconcileForegroundSwitchRow`（`openStudio` 已 confirm 后批量写入） |
| Reconcile 竞态 | `AppRouter` → `reconcileGenerationRef` |

## QA 清单

1. 显式返回 + 拒绝确认 → 留在 Studio，Agent 仍跑  
2. 底栏切走 + 拒绝 confirm → session drop，Agent abort  
3. Studio 内切第 4 个 live → `bodyOpen` 确认  
4. 第 4 个 live 按返回 → `bodyPark` 确认  
5. 3 live 挂起 + 第 4 个 idle 跑 Agent → `bodyRun` 确认  
