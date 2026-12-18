# 诊断与隐私（维护者）

产品合同见设置 → 隐私与诊断，以及计划「隐私可选的改进遥测架构」。

## 分层

- **L0 本机**：issue journal、网络审计、LLM sidecar、Session Inspector。
- **L1 共享诊断**：脱敏崩溃、报错和用量。自动发送是子开关，仅白名单错误（`isAutoUploadEligibleIssue`）。
- **L2 共享会话内容**：须先开共享诊断，再经 full-v1 与双 consent；只含已完成或已归档会话。
- **L3 工单**：帮助与反馈 / 送修官方（唯一整仓源码入口；可附会话）。

## 本机台账

`src/lib/diagnostics/cloudUploadLedger.ts` — 每次成功上云入账；设置 → **已发给线上服务** 只读展示并可删（`DELETE /v1/diagnostics/:id` · `DELETE /v1/diagnostics/uploads?all=1`）。

## 源码打包

共用 `codePackGate.ts`；送修走整仓，反馈若附代码仅相关档。
