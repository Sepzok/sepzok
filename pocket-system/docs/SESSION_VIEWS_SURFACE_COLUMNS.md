# Session Views：`surfaceColumns` 自适应样例（消费仓）

公开仓 `dsh-session-view` 的 integrating 只写机制句。本文件是消费仓样例。

## 注册

```ts
sessionView.registerView({
  id: 'example.board',
  title: 'Example',
  surfaceColumns: 2, // browse 时双栏；进 focus / 移动视图席宿主会传 1
  Component: ExampleBoard,
})
```

旧 `layoutMode: 'two-pane' | 'three-pane'` 仅在 `registerView` 时一次性映射，不再驱动几何。仅 `surfaceColumns: 1` 不进 focus；需要 focus 时另设 `preferFocus: true` 或走「打开会话」。勿再传 `switcherInline`（顶栏已改为浏览|对话席位）。

## 组件

```tsx
function ExampleBoard(props: { surfaceColumns?: 1 | 2 }) {
  const cols = props.surfaceColumns ?? 2
  if (cols === 1) {
    // 单列或主从叠放 — 移动视图席与 focus 右轨
    return <StackedMasterDetail />
  }
  return <SideBySideMasterDetail />
}
```

- 桌面 browse：`surfaceColumns === 2`，视图在 `main`。
- 桌面 focus（`openConversationSeat` / 「打开会话」）：`surfaceColumns === 1`，视图在官方右轨。
- 手机端：运行面固定单列，`surfaceColumns` 恒为 `1`。

按双栏设计的视图在收到 `1` 时仍须可用，不得空崩。
