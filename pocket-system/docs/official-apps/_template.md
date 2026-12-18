# 官方模板文档模板

每个 `docs/official-apps/<id>.md` 按下列章节填写（可删引导句，保留标题）。

## 1. 元数据

- **id**:
- **name**:
- **kind**: app | home | skin | scene | domain
- **tier**: simple | standard | complex
- **source**: builtin | cloud
- **domain**:
- **status**: doc | stub | ready
- **version**:
- **packageSlug** / **packageKey**:
- **platformExampleIds**:
- **heavy**:

## 2. 用户价值

一句话说明复制后能立刻做什么。

## 3. 范围与非目标

- 范围内：
- 非目标：

## 4. 依赖宿主 API / 权限 / 网关

列出 `pocket.*`、`set_meta`、`requestedCapabilities`、权限弹窗等。

## 5. 文件结构

预期 `index.html` / `styles.css` / `main.js`（或其它）。

## 6. 复制后行为与 storage 约定

- 官方模板层不落用户业务数据
- 复制件：新 appId、空 messages、前缀 localStorage / 宿主按 app 隔离
- 预览：ephemeral，退出丢弃

## 7. 验收清单

- [ ] 主路径可完成
- [ ] 移动端安全区 / 触控
- [ ] 断网或无网关时诚实空态（无假成功）
- [ ] 官方预览不落库
- [ ] （若 LLM）live smoke 通过 / 无 key 时脚本 FAIL

## 8. Studio Agent 参考要点

关联 `read_platform_example` id；勿把整包塞进 system prompt。

## 9. 已知缺口 / 下一优化点

## 10. 实现波次与 changelog

- 波次：A / B / C / D / E
- changelog：
