# 待办库 + 待办（`cloud-todo-store` / `cloud-todo-client`）

## 1. 元数据

| 字段 | 待办库 | 待办 |
|---|---|---|
| id | `cloud-todo-store` | `cloud-todo-client` |
| name | 待办库 | 待办 |
| source | `cloud` | `cloud` |
| packageSlug | `cloud-todo-store` | `cloud-todo-client` |
| platformExampleIds | `cloud-todo-store` · `cloud-fn-rpc` · `cloud-api-base` · `mine-connect` | `cloud-todo-client` · `cloud-fn-rpc` · `cloud-api-base` · `scan-dispatch` |

## 2. 用户价值

机主用待办库把列表存在已认领的 peer 上；另一台设备或轻应用窗口用待办客户端读写同一份列表。不是本机 `localStorage` 互抄，也不是官方随造云代持。

## 3. 范围与非目标

- **范围内**：声明式 `rpc` + KV（key `todos`）；分享 `sepzok-cloud-todo:v1:{fnId,label}`（不含 API 根）；客户端粘贴/扫码绑定；未登录时提示先登录线上服务。
- **非目标**：多人实时 CRDT；未装随造的浏览器待办页；让用户再贴服务地址。

## 4. 依赖

- 须已认领并登录一台常开的随造（`sepzok.cloud.fn.listBackends` 里已登录且不是官方）
- 线上根：`sepzok.cloud.getApiBase()`
- Store 发布：`sepzok.cloud.fn.publish({ kind:'rpc', ownerInvoke:false })`
- 读写：`invoke` + `kvGet` / `kvPut`

## 5. 验收

- [ ] 还没有已认领的 peer 时两边提示先认领并登录，无地址栏
- [ ] Store 添加一条 → Client 刷新可见并可勾选
- [ ] 分享串不含服务根；对端须已连同一 mine
