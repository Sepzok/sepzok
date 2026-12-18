/**
 * Host prompts: capability/app grants, gateway confirm, share, ports,
 * call alerts, modal defaults. Do not say 壳; keep 轻应用.
 */
export const promptsZh: Record<string, string> = {
  // ── Modal defaults ────────────────────────────────────────────────────
  'prompts.modal.confirm': '确认',
  'prompts.modal.cancel': '取消',

  // ── Capability grant ──────────────────────────────────────────────────
  'prompts.capabilityGrant.title': '允许使用以下服务？',
  'prompts.capabilityGrant.confirm': '允许',
  'prompts.capabilityGrant.deny': '不允许',
  'prompts.capabilityGrant.body':
    '「{appName}」想使用以下服务。允许后才会连接，不会获取你的密码或密钥，可随时在设置中更改。',
  'prompts.capabilityGrant.invoke.loadingTitle': '允许调用其他应用？',
  'prompts.capabilityGrant.invoke.loadingBody': '正在读取目标应用名称。',
  'prompts.capabilityGrant.invoke.title': '允许「{appName}」调用「{targetName}」？',
  'prompts.capabilityGrant.invoke.titleMulti': '允许「{appName}」调用以下应用？',
  'prompts.capabilityGrant.invoke.body':
    '允许后可将内容交给「{targetName}」处理，你会留在「{appName}」。',
  'prompts.capabilityGrant.invoke.bodyMulti':
    '允许后可将内容交给下列应用处理，你会留在当前应用。',
  'prompts.capabilityGrant.goSettings': '去设置',
  'prompts.capabilityGrant.request.provider': '外部服务（{provider}）',
  'prompts.capabilityGrant.request.connection': '已配置的外部连接',
  'prompts.capabilityGrant.request.llm': '在线 AI',
  'prompts.capabilityGrant.request.slm': '本机问答',
  'prompts.capabilityGrant.request.speech': '语音',
  'prompts.capabilityGrant.request.web': '联网搜索',
  'prompts.capabilityGrant.request.external': '外部服务',
  'prompts.capabilityGrant.request.lightAppUnknown': '未找到对应应用',
  'prompts.capabilityGrant.cap.read': '读取',
  'prompts.capabilityGrant.cap.write': '写入',
  'prompts.capabilityGrant.cap.writeLine': '写入一条记录',
  'prompts.capabilityGrant.cap.call': '调用',
  'prompts.capabilityGrant.cap.search': '搜索',
  'prompts.capabilityGrant.cap.web_search': '联网搜索',
  'prompts.capabilityGrant.cap.news_headlines': '新闻头条',
  'prompts.capabilityGrant.cap.notify': '通知',
  'prompts.capabilityGrant.cap.chat_completions': 'AI 对话',
  'prompts.capabilityGrant.cap.speech_recognize': '本机听写',
  'prompts.capabilityGrant.cap.speech_recognize_online': '在线听写',
  'prompts.capabilityGrant.cap.speech_synthesis': '本机朗读',
  'prompts.capabilityGrant.cap.speech_synthesis_online': '在线朗读',
  'prompts.capabilityGrant.capSeparator': '、',
  'prompts.capabilityHeal.grantCancelled': '请先允许使用后重试。',
  'prompts.capabilityHeal.packCancelled': '请先启用本机模型后重试。',
  'prompts.capabilityHeal.permissionDenied': '请先授予权限后继续。',
  'prompts.capabilityHeal.unresolved': '启用失败，请重试。',
  'prompts.capabilityHeal.packTitle': '下载并启用',
  'prompts.capabilityHeal.packConfirm': '下载并启用',
  'prompts.capabilityHeal.packBusy': '正在准备',
  'prompts.capabilityHeal.packBody': '启用后即可在应用中使用。',
  'prompts.capabilityHeal.downloadFailed': '下载失败，请重试。',

  // ── App access grant ──────────────────────────────────────────────────
  'prompts.appAccessGrant.bullet.noLocalData':
    '不会读取该应用里的笔记、提醒等数据',
  'prompts.appAccessGrant.bullet.noRawToAgent':
    '不会向创作助手提供源码原文',
  'prompts.appAccessGrant.bullet.llmIndependent':
    '需另行开启「AI 对话」授权；未开启时请先到设置中开启',
  'prompts.appAccessGrant.goSettings': '去设置',
  'prompts.appAccessGrant.invoke.bullet.opensWithContent':
    '将打开该应用，并向其传递相关内容',
  'prompts.appAccessGrant.invoke.bullet.revokeInSettings':
    '可在设置 → 开发者选项 → 跨应用代码参考中撤销授权',

  // ── Gateway confirm ───────────────────────────────────────────────────
  'prompts.gatewayConfirm.title': '允许外部访问？',
  'prompts.gatewayConfirm.confirm': '允许一次',
  'prompts.gatewayConfirm.from': '来自：{principal}',
  'prompts.gatewayConfirm.principalAppPrefix': '「{appId}」',
  'prompts.gatewayConfirm.action': '要访问：{name}',

  // ── Studio HTTP gateway setup ─────────────────────────────────────────
  'prompts.httpGateway.title': '添加 HTTP 连接',
  'prompts.httpGateway.confirm': '保存',
  'prompts.httpGateway.hint': '说明：{hint}',
  'prompts.httpGateway.connectionId': '连接标识',
  'prompts.httpGateway.label': '显示名称',
  'prompts.httpGateway.baseUrl': '接口地址',
  'prompts.httpGateway.bearer': '访问令牌（选填）',
  'prompts.httpGateway.headers': '请求头 JSON（选填）',
  'prompts.httpGateway.headersHint': '例如 {"Authorization":"Bearer …"}',
  'prompts.httpGateway.err.baseUrl': '请填写有效的 http(s) 接口地址',
  'prompts.httpGateway.err.headers': '请求头须是 JSON 对象',
  'prompts.httpGateway.err.id': '连接标识格式无效',
  'prompts.httpGateway.cancelledAgent': '用户取消了 HTTP 连接配置。',
  'prompts.httpGateway.noUi': '需要配置 HTTP 连接，但当前没有配置界面。',
  'prompts.httpGateway.agentSaved': '用户已保存 HTTP 连接 {id}，可 list_capabilities 后继续。',

  // ── Share receiver picker ─────────────────────────────────────────────
  'prompts.shareReceiver.ariaLabel': '选择接收分享的应用',
  'prompts.shareReceiver.title': '打开分享内容',
  'prompts.shareReceiver.body': '选择用哪个应用处理分享内容。',
  'prompts.shareReceiver.cancel': '取消',

  // ── Port picker ───────────────────────────────────────────────────────
  'prompts.portPicker.ariaLabel': '选择接收方',
  'prompts.portPicker.title': '选择下一步',
  'prompts.portPicker.body':
    '请选择由哪个应用接收内容。',
  'prompts.portPicker.cancel': '取消',

  // ── Call alert ────────────────────────────────────────────────────────
  'prompts.callAlert.kicker': '随造提醒',
  'prompts.callAlert.emptyBody': '—',
  'prompts.callAlert.dismiss': '忽略',
  'prompts.callAlert.accept': '接听',

  // ── Share target ──────────────────────────────────────────────────────
  'prompts.share.boot.preparingCompose': '正在用分享内容准备新建…',
  'prompts.share.boot.readingPage': '正在读取分享的页面…',
  'prompts.share.boot.noPayload':
    '未收到分享内容。请从其他应用再次分享到随造。',
  'prompts.share.boot.importingPackage': '正在导入分享的应用包…',

  // ── Share compose ─────────────────────────────────────────────────────
  'prompts.shareCompose.seedIntro':
    '请根据以下分享内容创建轻应用（可先改需求再点发送）：',
  'prompts.shareCompose.seedIntroWithPage':
    '请根据下面这份链接页面的内容做一个对应的轻应用，不要只做打开原网页的空应用：',
  'prompts.shareCompose.textLabel': '文本：',
  'prompts.shareCompose.urlLine': '链接：{url}',
  'prompts.shareCompose.pageTitle': '页面标题：{title}',
  'prompts.shareCompose.pageDescription': '简介：{description}',
  'prompts.shareCompose.pageBody': '页面正文：',
  'prompts.shareCompose.pageTruncated': '（正文已截断）',
  'prompts.shareCompose.pageFetchFailed': '链接页面读取失败：{reason}',
  'prompts.shareCompose.imageLine':
    '图片：已保存到 shared/share-image.{ext}（文件内容为 data URL，可在界面中用 <img src="…"> 引用）。',
  'prompts.shareCompose.emptyPayload': '（分享内容为空）',
  'prompts.shareCompose.newAppName': '未命名应用',

  // ── Share outbound ────────────────────────────────────────────────────
  'prompts.shareOutbound.invalidParams':
    '分享参数无效：需要对象 { text?, url?, title?, file? }',
  'prompts.shareOutbound.fileMustBeObject':
    'file 须为对象 { name, mimeType, dataUrl|base64 }',
  'prompts.shareOutbound.fileNameRequired': 'file.name 不能为空',
  'prompts.shareOutbound.fileMimeRequired': 'file.mimeType 不能为空',
  'prompts.shareOutbound.fileDataRequired': 'file 须提供 dataUrl 或 base64',
  'prompts.shareOutbound.fileNameNoPath': 'file.name 不能包含路径分隔符',
  'prompts.shareOutbound.emptyContent':
    '分享内容为空：请提供 text、url 或 file',
  'prompts.shareOutbound.bridgeTooLarge':
    '内容过大，无法分享。请移除图片或清理部分运行记录后重试。',
}
