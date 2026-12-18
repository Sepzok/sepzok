import { CLOUD_BACKUP_AVAILABLE } from '../../../cloud/backupAvailability.ts'
import { PERSONAL_WEB } from '../../../personalWeb.ts'

/** In-app help: how to use host features. */
export const helpZh: Record<string, string> = {
  'help.hint': '按分类查看使用方法。',
  'help.openSettings': '前往设置',

  'help.section.start.title': '快速上手',
  'help.section.start.preview': '认识随造与底栏导航',
  'help.section.home.title': '首页',
  'help.section.home.preview': '常用应用、扫一扫与外观',
  'help.section.library.title': '应用',
  'help.section.library.preview': '我的应用、内置内容、导入与分享',
  'help.section.discover.title': '发现',
  'help.section.discover.preview': '先体验，再添加到应用库',
  'help.section.make.title': '创建应用',
  'help.section.make.preview': '描述需求，边看预览边修改',
  'help.section.ask.title': '对创作助手说',
  'help.section.ask.preview': '按能力查看示例说法',
  'help.section.create.title': '游戏与 3D',
  'help.section.create.preview': '创建小游戏或制作道具',
  'help.section.ai.title': 'AI 与输入',
  'help.section.ai.preview': '官方 AI、语音和键盘',
  'help.section.connect.title': '连接与投屏',
  'help.section.connect.preview': '本机服务、投到大屏',
  'help.section.account.title': '账号与数据',
  'help.section.account.preview': '登录、额度、付费、注销、隐私与举报',
  'help.section.support.title': '排查与联系',
  'help.section.support.preview': '登录、付费、恢复故障与联系我们',
  'help.section.more.title': '更多设置',
  'help.section.more.preview': '显示、主题、联网记录与开发者选项',

  'help.article.start-what.title': '随造是什么',
  'help.article.start-what.preview': '在手机上创建、使用并随身携带',
  'help.article.start-what.body':
    !CLOUD_BACKUP_AVAILABLE
      ? '随造用于在手机上创建并运行自己的轻应用，可以是自用的小工具，也可以是小游戏。\n\n创建完成的应用保存在本机。未登录时，可以打开已添加的应用。\n\n登录随造账号后，可使用官方模型和意见反馈。想创建新应用，点底栏「创建」，描述你的需求。'
      : '随造用于在手机上创建并运行自己的轻应用，可以是自用的小工具，也可以是小游戏。\n\n创建完成的应用保存在本机。未登录时，可以打开已添加的应用。\n\n登录随造账号后，可使用官方模型、云备份和意见反馈。想创建新应用，点底栏「创建」，描述你的需求。',

  'help.article.start-tabs.title': '底栏导航',
  'help.article.start-tabs.preview': '创建、管理、听写、发现、设置',
  'help.article.start-tabs.body':
    '首页底部是常用入口：创建、管理、听写、发现、设置，听写位于中间。\n\n点「创建」新建应用；点「管理」查看对话；点「发现」浏览示例，点「做同款」即可创建；点「设置」调整选项。进入页面后底栏隐藏，返回即回到首页。\n\n更换颜色或首页套装，请前往设置 → 主题。',

  'help.article.start-first.title': '创建第一个应用',
  'help.article.start-first.preview': '描述需求，边看预览边修改',
  'help.article.start-first.body':
    '点底栏「创建」，描述你的需求，例如「记录今天喝了几杯水」。\n\n查看预览后，继续说明需要修改的地方，满意后即可保存使用。\n\n之后可在首页或「管理」中打开应用，点「修改」继续完善。',

  'help.article.home-inuse.title': '首页宫格',
  'help.article.home-inuse.preview': '查看应用图标，左右滑动翻页',
  'help.article.home-inuse.body':
    '首页以宫格显示应用图标，左右滑动可翻页。\n\n点击图标即可打开应用。需要整理时，点底栏左侧菜单中的「管理应用」，在首页直接整理，完成后点「完成」。\n\n暂无应用时，点「创建」，或前往「发现」。未完成的应用带有标记，点击可继续之前的对话。',

  'help.article.home-dictate.title': '按住说话',
  'help.article.home-dictate.preview': '按住底栏中间说话，松开结束',
  'help.article.home-dictate.body':
    '底栏中间是听写：按住说话，松开结束；单击会提示按住。\n\n说话时可以说出已添加应用的名称或操作，并附上内容，例如「打开首页快捷操作，写笔记：买牛奶」。打开前会先询问确认。\n\n首页暂无应用时，点「创建」，或前往「发现」。',

  'help.article.home-scan.title': '扫一扫',
  'help.article.home-scan.preview': '对准二维码，按内容打开',
  'help.article.home-scan.body':
    '在首页点「扫一扫」并对准二维码，随造会根据内容打开对应功能，例如投屏或附近互传。\n\n你创建的应用也可以通过扫码打开：先将应用添加到应用库，再回到首页扫描该应用约定的二维码。\n\n识别失败时，请更换二维码重试。首次使用需允许相机权限。',

  'help.article.home-theme.title': '更换主题与套装',
  'help.article.home-theme.preview': '颜色、图标与首页布局',
  'help.article.home-theme.body':
    '设置 → 主题：更换颜色和图标。浅色与深色跟随「显示」中的设置。\n\n也可以更换首页套装，默认是首页仪表盘。\n\n设置 → 显示：选择浅色、深色，或跟随系统。',

  'help.article.library-shelves.title': '我的应用',
  'help.article.library-shelves.preview': '自己创建和添加的应用',
  'help.article.library-shelves.body':
    '应用库的「我的应用」中，是你创建或添加的应用。\n\n也可在「发现」点「做同款」创建，或通过导入文件、附近互传获取。未登录时也能打开已添加的应用。',

  'help.article.library-open.title': '打开与修改',
  'help.article.library-open.preview': '打开应用，或进入管理',
  'help.article.library-open.body':
    '在首页点底栏左侧菜单中的「管理应用」，即可在宫格上整理应用。顶栏可多选、显示或隐藏分类；底栏可打开整理助手；分类里可选回收站。完成后点「完成」。\n\n重命名、设置分类、分享、删除或权限，请使用应用上的菜单。已删除的应用在回收站中，可以恢复。',

  'help.article.library-transfer.title': '导入导出与附近互传',
  'help.article.library-transfer.preview': '文件、剪贴板与附近设备',
  'help.article.library-transfer.body':
    '通过应用菜单，可以导出文件、复制到剪贴板，或分享到其他应用。\n\n连接同一 Wi‑Fi 时，可用「附近互传」与附近的手机互传应用：双方都打开「附近互传」，选择对方设备即可。在电脑上打开预览时，在「发现」页的「附近互传」中选择应用，用手机扫码即可添加。\n\n收到他人发来的应用，可从文件或剪贴板导入。',

  'help.article.library-pin.title': '添加到主屏幕、导出网页与生成安装包',
  'help.article.library-pin.preview': '添加到主屏幕、导出网页或生成安装包',
  'help.article.library-pin.body':
    '常用应用可以添加到系统主屏幕，之后点击图标即可打开。\n\n需要独立的网页图标时：在应用菜单中选「导出网页」，将得到的压缩包上传到你自己的网站空间，再用 Safari 打开对应网址并「添加到主屏幕」。仅适合网页运行的应用支持导出。\n\n清除网站数据可能导致主屏幕网页中的数据丢失。可在应用内「导出数据」进行备份，再在随造中通过「导入数据备份」恢复。打开网页时也会定期提醒备份。\n\n安装版还可将应用生成安装包：在菜单中选「生成安装包」，可发送给他人或在本机安装，安装后打开即是该应用。网页版不提供此功能。',

  'help.article.library-restore.title': '恢复应用与版本',
  'help.article.library-restore.preview': '回收站、官方更新与恢复旧版',
  'help.article.library-restore.body':
    PERSONAL_WEB
      ? '已删除的应用在应用库的回收站中，可以恢复。'
      : '已删除的应用在应用库的回收站中，可以恢复。\n\n官方应用有更新时，可在菜单中选「更新到官方新版」，也可选「恢复到更新前」。\n\n本机备份在设置 → 数据 → 本地数据。卸载重装后，可从备份文件恢复。',

  'help.article.discover-try.title': '体验和添加到应用库',
  'help.article.discover-try.preview': '先体验，满意再添加',
  'help.article.discover-try.body':
    '「发现」页可浏览示例卡片，点「做同款」即可创建一款同样的应用；顶部还有附近互传和导入。\n\n其他应用可通过导入文件或附近互传获取。\n\n设备配对和对方设备的应用在首页「互联」中。从文件或剪贴板导入，也可以通过应用菜单进入。',

  'help.article.open-app-replica.title': '在多台设备上使用同一应用',
  'help.article.open-app-replica.preview': '打开对方应用时选择数据来源',
  'help.article.open-app-replica.body':
    '在首页切换到「互联」：已连接过的设备会自动连接并显示对方的应用；首次配对时，先核对附近设备的识别码，再允许对方发现本机。\n\n打开对方应用时，先选择打开方式：「使用自己的数据」会将应用添加到本机；「使用对方的数据」则保留在「互联」中，离线时可查看已保存的内容，下次同步时以对方内容为准。',

  'help.article.make-describe.title': '怎么描述',
  'help.article.make-describe.preview': '给谁用、用来做什么',
  'help.article.make-describe.body':
    '点「创建」开始。先说明给谁用、用来做什么，例如「给自己记录服药」或「做一款小游戏」。\n\n每次只描述一件事。生成后查看预览，再继续修改。想了解还能添加哪些能力，请查看使用说明 → 对创作助手说。\n\n颜色、画面、输入方式等选项，询问后勾选「记住」，下次不再询问。可在设置 → 制作偏好中修改。',

  'help.article.make-preview.title': '预览与修改',
  'help.article.make-preview.preview': '查看效果，再说明修改内容',
  'help.article.make-preview.body':
    '先查看预览，需要修改时直接说明。\n\n完成后，应用会出现在首页和「管理」中，可随时打开，或点「修改」继续完善。\n\n也可以录屏分享给他人。',

  'help.article.make-plan-history.title': '历史版本',
  'help.article.make-plan-history.preview': '查看以前写过的任务计划',
  'help.article.make-plan-history.body':
    '在制作页的「历史」里查看历史版本，分计划版本和应用版本两部分。\n\n计划版本可查看任一版本当时的任务计划，仅供浏览；当前版本仍显示在计划页。完成第一版后，应用蓝图也会列在这里。\n\n应用版本可恢复到更早的版本，恢复前会再次确认。',

  'help.article.make-prefs.title': '制作偏好',
  'help.article.make-prefs.preview': '已记住的选择，下次不再询问',
  'help.article.make-prefs.body':
    '创建时询问过并勾选「记住」的选项，保存在设置 → 制作偏好。\n\n关闭「记住选择」后，下次创建同类应用时会再次询问。',

  'help.article.make-repair.title': '官方修复',
  'help.article.make-repair.preview': '将问题应用提交给官方修复',
  'help.article.make-repair.body':
    '修改应用时，可在菜单中选「官方修复」。描述问题并确认后，应用代码将发送给官方。\n\n需要先登录。处理进度可在设置 → 帮助与反馈中查看。修复完成后，可用修复版替换本机的应用。\n\n日常使用无需提交。',

  'help.article.ask-how.title': '可以怎么说',
  'help.article.ask-how.preview': '说明用途，再补充需要的能力',
  'help.article.ask-how.body':
    '点「创建」，先说明给谁用、用来做什么，再补充需要的能力，例如「到点提醒我」或「按住说话转文字」。\n\n以下各篇按能力列出示例说法。有演示的，可在「应用 → 内置」中按分类打开查看；没有演示的，直接描述即可。\n\n每次只描述一件事。生成后查看预览，再继续修改。\n\n想让创作助手立即打开某个已添加的应用并带上内容，请查看「让创作助手打开应用」。',

  'help.article.ask-invoke.title': '让创作助手打开应用',
  'help.article.ask-invoke.preview': '说出应用名称，并附上内容',
  'help.article.ask-invoke.body':
    '前面各篇介绍如何创建新应用，本篇介绍修改应用时，如何让创作助手立即打开其他应用。\n\n目标应用需已添加到应用库，并且带有快捷操作或支持接收内容。可在「应用 → 内置 → 能力」中打开「首页快捷操作」，添加到应用库后体验。\n\n示例说法：「打开首页快捷操作，写笔记：买牛奶」「用笔记应用记下：明天下午开会」。\n\n首次使用时会询问是否允许打开并带上内容。如需取消授权，可在设置 → 开发者选项 → 跨应用代码参考中撤销。\n\n想使用自己接入的服务或搜索网页，请查看「自己的服务与同网房间」「搜索网页」。',

  'help.article.ask-remind.title': '提醒与唤起',
  'help.article.ask-remind.preview': '到点提醒、全屏唤起和信息栏提示',
  'help.article.ask-remind.body':
    '在「应用 → 内置 → 提醒」中打开「提醒演示」「全屏唤起演示」或「首页信息栏演示」。\n\n示例说法：「十分钟后提醒我喝水」「到点后全屏提醒我」「在首页信息栏显示一句提示」。\n\n应用添加到应用库后，提醒才会生效；预览中仅展示说明。',

  'help.article.ask-share.title': '分享和剪贴板',
  'help.article.ask-share.preview': '接收分享、发送内容与复制粘贴',
  'help.article.ask-share.body':
    '在「应用 → 内置 → 分享」中查看演示。\n\n示例说法：「接收其他应用分享的文字」「点击后把结果分享出去」「点击复制，或粘贴剪贴板内容」。\n\n在其他应用中点「分享到」并选择随造后，可选择由哪个应用接收，或用分享的内容新建应用。读写剪贴板需在应用内点击后进行。',

  'help.article.ask-home.title': '快捷操作与扫码打开',
  'help.article.ask-home.preview': '快捷操作，扫码打开自己的应用',
  'help.article.ask-home.body':
    '在「应用 → 内置 → 能力」中打开「首页快捷操作」或「扫码打开」。使用快捷操作前，需先将应用添加到应用库，再到「应用」列表点「操作」；仅从内置中打开时，列表不显示操作。\n\n添加到应用库后，也可以按住说话并说出操作名称。修改应用时想让创作助手立即打开并带上内容，请查看「让创作助手打开应用」。\n\n示例说法：「给这个应用添加两个快捷操作，一个写笔记，一个查找」「扫描 demosc: 开头的二维码时打开这个应用」。\n\n扫码打开：先打开或添加「扫码打开」，再回到首页扫描约定开头的二维码。投屏、口信等二维码仍由随造优先识别。应用列表中的摘要内容，请查看「应用列表摘要」。',

  'help.article.ask-list.title': '应用列表摘要',
  'help.article.ask-list.preview': '在应用列表中显示当前状态',
  'help.article.ask-list.body':
    '在「应用 → 内置 → 能力」中打开「首页摘要」。先添加到应用库，再到「应用」列表查看摘要；仅从内置中打开时，列表不显示摘要。\n\n示例说法：「在应用列表摘要中显示今天喝了几杯水」「摘要显示上次记录的内容」。\n\n摘要仅保存在本机，不会写入应用简介，也不随应用导出。',

  'help.article.ask-device.title': '相册、步数、横竖屏、常亮震动',
  'help.article.ask-device.preview': '拍照选图、读取步数、横屏与屏幕常亮',
  'help.article.ask-device.body':
    '在「应用 → 内置 → 界面」中查看演示；常亮与震动请打开「常亮和震动」。\n\n示例说法：「从相册选一张图片」「读取今天的步数」「这个游戏需要横屏」「游戏中保持屏幕常亮，碰撞时震动」。\n\n步数、常亮和震动仅安装版支持，网页版无法体验。',

  'help.article.ask-look.title': '页面外观',
  'help.article.ask-look.preview': '刘海适配、弹窗、状态栏与配色',
  'help.article.ask-look.body':
    '在「应用 → 内置 → 界面」和「能力」中查看演示。\n\n示例说法：「按钮不要被刘海遮挡」「开始面板要完整显示」「状态栏颜色与页面保持一致」「应用内可切换浅色和深色」「刷新后保留已记录的内容」。\n\n全局的浅色与深色仍在设置 → 显示中调整。',

  'help.article.ask-ai.title': '问答、翻译和看图',
  'help.article.ask-ai.preview': '问答、逐字显示、看图与中英互译',
  'help.article.ask-ai.body':
    '官方对话在设置 → AI，听写和朗读在设置 → 语音与模型。也可在「发现」点「做同款」从示例入手。\n\n示例说法：「一次回答完整」「回答逐字显示」「拍照后询问图中内容」「中英互译」。翻译还可使用线上的「中英互译」。',

  'help.article.ask-keyboard.title': '键盘与润色',
  'help.article.ask-keyboard.preview': '随造键盘、听写与输入后润色',
  'help.article.ask-keyboard.body':
    '设置 → 开发者选项 → 键盘：选择随造键盘或听写，选择后才会作为系统输入法使用。你创建的键盘应用也会出现在列表中。线上的「随造听写」可先体验。\n\n示例说法：「做一款按住说话转文字的键盘」「按键支持连续点击两次」「键盘紧贴屏幕底部」。\n\n密码和锁屏数字不会被记录或修改。',

  'help.article.ask-connect.title': '自己的服务与同网房间',
  'help.article.ask-connect.preview': '调用自己的服务，同一 Wi‑Fi 下联机',
  'help.article.ask-connect.body':
    '本机服务在设置 → 开发者选项中。在本机服务中接入自己的服务后，密钥仅保存在本机。\n\n示例说法：「列出我已授权的服务并测试」「在同一 Wi‑Fi 下创建房间，两人联机」。\n\n搜索网页、保存到自己的服务、复用已扫码的连接，请查看后面几篇。',

  'help.article.ask-search.title': '搜索网页',
  'help.article.ask-search.preview': '搜索网上的信息',
  'help.article.ask-search.body':
    '在「应用 → 内置 → 能力」中打开「联网搜索」。搜索尚未就绪或未获允许时，会显示相应提示。\n\n示例说法：「搜索一下网上的说法」。',

  'help.article.ask-connections.title': '复用已有连接',
  'help.article.ask-connections.preview': '在口信中扫码一次，其他应用可直接使用',
  'help.article.ask-connections.body':
    '在「应用 → 内置 → 能力」中打开「已配对连接」。暂无连接时，先在「口信」中扫描登录码。\n\n示例说法：「这个应用直接使用口信中已有的连接，无需再次扫码」。\n\n需要先登录。对方无需安装随造，通过链接即可回复。',

  'help.article.ask-weixin.title': '口信、店招和电脑会话',
  'help.article.ask-weixin.preview': '店招、口信、随身办、电脑会话',
  'help.article.ask-weixin.body':
    '店招、口信、随身办、电脑会话需通过导入文件添加。\n\n示例说法：「做一张店铺名片，把链接分享出去」「做一个留言箱，邀请他人一起聊天」「说一句话就能办事，提醒和搜索由本机完成」。\n\n店招需要先将常开设备加入我的设备。口信需要登录随造账号。电脑会话需在应用内扫描登录码，或粘贴登录码。对方无需安装随造，通过链接即可回复。',

  'help.article.ask-game.title': '平面游戏和 3D',
  'help.article.ask-game.preview': '即点即玩的小游戏，或立体游戏',
  'help.article.ask-game.body':
    '平面小游戏：在「应用 → 内置 → 能力」中打开「平面小游戏」。示例说法：「做一个左右点击接金币的游戏」。\n\n立体游戏或对战游戏：进入「做游戏」，示例说法：「做一款可以行走和战斗的游戏」。需先开启立体游戏；免费素材需联网获取。\n\n道具可在「3D 建模」中制作完成后，再用于游戏。',

  'help.article.ask-studio.title': '修改应用时的能力',
  'help.article.ask-studio.preview': '测试、素材、场景、首页布局与说明整理',
  'help.article.ask-studio.body':
    '以下能力没有单独的设置项，仅在修改应用时使用，直接对创作助手说明即可。\n\n示例说法：「给这个应用添加几条测试」「把这张图片加入应用」「让这个应用向场景发送结果」「更换首页布局」「精简这段说明」。\n\n带有快捷操作或支持接收内容的应用，可由创作助手打开并带上内容。如需取消授权，可在设置 → 开发者选项 → 跨应用代码参考中撤销。\n\n场景联动和会话归档可在「应用 → 内置 → 能力」中查看演示。首页联动、说明整理和免费素材包仅在修改应用时可用。',

  'help.article.create-play.title': '做游戏',
  'help.article.create-play.preview': '通过对话创建小游戏',
  'help.article.create-play.body':
    '在设置或应用库中打开「做游戏」，通过对话创建小游戏，完成后保存到应用库。\n\n平面小游戏的示例说法：「做一个左右点击接金币的游戏」。3D 游戏的示例说法：「做一款可以行走和战斗的游戏」。\n\n游戏在随造内打开游玩。建议先完成一款可玩的版本，再逐步完善。',

  'help.article.create-p3d.title': '3D 建模',
  'help.article.create-p3d.preview': '制作道具并用于应用',
  'help.article.create-p3d.body':
    '「3D 建模」用于制作道具，完成后可用于游戏或应用。\n\n使用前需在设置中开启并授权。',

  'help.article.create-draw.title': '画素材',
  'help.article.create-draw.preview': '绘制图标和贴图并用于应用',
  'help.article.create-draw.body':
    '「画素材」用于绘制图标和贴图，完成后可用于应用。\n\n使用前需在设置中开启并授权。',

  'help.article.ai-official.title': '官方 AI',
  'help.article.ai-official.preview': '登录后用官方模型和额度',
  'help.article.ai-official.body':
    '创建应用和对话都可以使用官方模型。在设置 → AI 中选择官方服务，并登录随造账号。额度用完时会有提示，可在此获取额度。\n\n未登录时，仍可打开已添加的应用。',

  'help.article.ai-ondevice.title': '本机模型',
  'help.article.ai-ondevice.preview': '随版本开放，用于简短问答',
  'help.article.ai-ondevice.body':
    '在开放本机模型的版本中，可以将模型下载到手机，简短问答无需使用官方服务。\n\n在设置 → 语音与模型中下载并启用。对创作助手说「用本机模型回答简短问题」或「输入后用本机模型润色句子」即可。',

  'help.article.ai-speech.title': '语音',
  'help.article.ai-speech.preview': '听写和朗读，也可离线',
  'help.article.ai-speech.body':
    '设置 → 语音与模型：听写与朗读。\n\n在应用的输入框上按住说话，松开后转为文字；也可切换为按住说话条。首次使用需允许麦克风权限。可对创作助手说「按住说话转文字」或「朗读这段话」。\n\n朗读可选择音色，较长的内容会分段朗读。',

  'help.article.ai-keyboard.title': '键盘',
  'help.article.ai-keyboard.preview': '随造键盘和听写',
  'help.article.ai-keyboard.body':
    '设置 → 开发者选项 → 键盘：选择随造键盘或听写，选择后才会作为系统输入法使用。\n\n你创建的键盘应用也会出现在列表中。示例说法请查看使用说明 → 对创作助手说 → 键盘与润色。\n\n密码和锁屏数字不会被记录。',

  'help.article.connect-gateway.title': '本机服务',
  'help.article.connect-gateway.preview': '授权应用调用你的服务',
  'help.article.connect-gateway.body':
    '设置 → 开发者选项 → 本机服务：允许应用调用你已授权的服务，例如自己的业务系统、新闻数据，或手机端 MCP。\n\n先配对，再按应用授权。密钥仅保存在本机，不随应用导出。\n\n接入电脑上的其他服务时，请按页面提示粘贴配置。\n\n打开已添加的应用并带上内容，请查看「按住说话」和「让创作助手打开应用」。',

  'help.article.connect-cast.title': '投到大屏',
  'help.article.connect-cast.preview': '同一 Wi‑Fi 或远程投屏',
  'help.article.connect-cast.body':
    '同一 Wi‑Fi：在电脑上打开发现页，输入手机上显示的数字。配对成功后，在手机上核对四位数字，再选择要投屏的应用。\n\n不在同一网络：改用远程投屏。扫描电脑上的二维码，或输入投屏号码；之后在电脑上核对四位数字并点「允许」，再选择应用。\n\n连接后还可与电脑互传文件。修改应用或传到手机，请使用电脑上的随造。结束时点「结束投屏」。\n\n首页「扫一扫」也可加入当前投屏。',

  'help.article.connect-share.title': '系统分享',
  'help.article.connect-share.preview': '接收或发送分享内容',
  'help.article.connect-share.body':
    '在其他应用中点「分享到」并选择随造，可选择由哪个应用接收，或用分享的内容新建应用。也可对创作助手说「把刚分享进来的内容写成笔记」。\n\n随造中的应用也可通过「分享到…」发送内容。示例说法：「接收其他应用分享的文字」「点击后复制到剪贴板」。\n\n将应用发给他人，可使用分享、导出文件或附近互传。',

  'help.article.account-login.title': '登录随造账号',
  'help.article.account-login.preview': !CLOUD_BACKUP_AVAILABLE
    ? '官方模型与意见反馈'
    : '官方模型、云备份与意见反馈',
  'help.article.account-login.body':
    !CLOUD_BACKUP_AVAILABLE
      ? '在设置顶部登录后，可使用官方模型或提交意见反馈。\n\n未登录时仍可打开本机作品。'
      : '使用官方模型、云备份、意见反馈、口信和远程投屏，需先登录随造账号。\n\n在设置顶部点「登录」。以上服务由随造官方提供。\n\n未登录时，已添加的应用仍可正常使用。',

  'help.article.home-cloud.title': '我的设备与互联',
  'help.article.home-cloud.preview': '自己的设备与他人的设备',
  'help.article.home-cloud.body':
    '在首页底栏可切换「我的设备」和「互联」。\n\n「我的设备」包括本机，以及已确认属于你的其他设备（含常开设备）。「互联」显示他人的设备。',

  'help.article.account-backup.title': '云备份',
  'help.article.account-backup.preview': '登录后上传备份，也可导出文件',
  'help.article.account-backup.body':
    '在设置顶部的「账号与登录」中登录。云备份在设置 → 数据。\n\n上传的内容是应用库的备份。卸载会清除本机应用库，可通过备份恢复；也可导出为文件，或从文件导入。备份需手动上传。\n\n备份中如包含本机的 AI 服务设置，请勿发送给他人。',

  'help.article.account-feedback.title': '帮助与反馈',
  'help.article.account-feedback.preview': '描述遇到的问题与建议',
  'help.article.account-feedback.body':
    '在设置顶部可发送反馈，请描述遇到的问题和你的期望。\n\n针对轻应用，可在创作预览的「确认」旁、应用菜单或全屏运行页右上角选择「反馈与举报」。提交后可在「我的反馈」中查看进度。\n\n网上违法和不良信息也可拨打 12377 举报。\n\n可同时附上运行记录。运行记录默认仅保存在本机，经你确认后才会发送。',

  'help.article.account-update.title': '应用更新',
  'help.article.account-update.preview': '检查并安装新版本',
  'help.article.account-update.body':
    '安装版可在设置 → 关于随造中检查新版本。有更新时会提示，底栏「设置」上也会显示红点。\n\n不会自动下载，按提示安装即可。',

  'help.article.account-quota.title': '订阅与额度',
  'help.article.account-quota.preview': '套餐包含什么、额度如何消耗',
  'help.article.account-quota.body.cn':
    '套餐包含官方 AI 等官方服务的使用额度，具体价格以官网价格页为准。每月赠送额度在周期结束时重置；单独购买的额度包用完为止，不设到期日。消耗顺序为：月赠额度、奖励额度、购买额度。额度仅可用于官方服务，不可转让或兑现。\n\n登录后打开设置 → 账号，在「获取额度」一行可查看剩余；也可在设置 → AI 点「查看额度」。',
  'help.article.account-quota.body.intl':
    '套餐包含官方 AI 等官方服务的使用额度，价格以你所在版本提供的页面为准。订阅方案含每日共享额度；额度包按剩余量消耗。额度仅可用于官方服务，不可转让或兑现。\n\n登录后打开设置 → 账号，在额度相关一行查看剩余；或在设置 → AI 中查看官方服务额度。',

  'help.article.account-billing.title': '购买、续费与取消',
  'help.article.account-billing.preview': '付款方式与到期后怎么办',
  'help.article.account-billing.body.cn':
    '付费方案与额度包须商务洽谈并签订合同，人民币一次性预付，不会自动续费。价格页所列金额为参考价。当前付费期结束后回到免费档，续购须联系商务（contact@sepzok.com）。\n\n入口：登录后打开设置 → 账号，点「商务洽谈」或「获取额度」中的商务洽谈，按价目页说明联系商务。',
  'help.article.account-billing.body.intl':
    '在网页结账页通过 Paddle 订阅，支持 7 天试用（以页面说明为准），到期会自动续订。可在 Paddle 客户门户取消自动续订。\n\n通过 Google Play 或 App Store 购买的，在对应商店的订阅管理中取消。入口：设置 → 账号中的订阅或购买相关行。',

  'help.article.account-refund.title': '账单与退款',
  'help.article.account-refund.preview': '14 天内按未消耗部分退款',
  'help.article.account-refund.body.cn':
    '自购买之日起 14 天内（含第 14 天），可申请退还未消耗的部分。套餐按当前付费期内已用月赠额度占比折算；额度包按剩余额度占比；已消耗不退。退款后套餐回到免费档，额度包剩余清零。\n\n发邮件至 contact@sepzok.com，写明随造账号绑定的手机号、支付渠道（合同约定）、订单号或扣款日期。退款按合同约定由原支付渠道或双方约定方式办理。应用商店购买按商店规则办理。',
  'help.article.account-refund.body.intl':
    '自购买之日起 14 天内（含第 14 天），可申请退还未消耗的部分。订阅按当前计费期额度已用占比折算；额度包按未用额度占比。退款后相应权益收回。\n\n发邮件至 contact@sepzok.com，写明账单邮箱与扣款日期；也可直接向 Paddle（paddle.net）申请。通过应用商店购买的，按商店退款规则办理。',

  'help.article.account-close.title': '注销账号与数据',
  'help.article.account-close.preview': '会删除什么、会保留什么',
  'help.article.account-close.body.cn':
    '应用内：设置 → 账号 → 注销账号。网页：sepzok.com 上的账号注销页。提交后立即生效，无法撤销。\n\n注销前可在设置 → 数据 → 云备份导出或删除不需要的备份。将删除账号资料、登录凭证、云备份、已上传的诊断与反馈等；订单与支付记录依法保留不少于三年。仅保存在本机的轻应用与文件不随注销删除，需在应用内删除或卸载应用。',
  'help.article.account-close.body.intl':
    '应用内：设置 → 账号 → 注销账号。也可在 https://en.sepzok.com/account-delete.en.html 提交。提交后无法撤销。\n\n将删除账号资料、登录凭证及与账号绑定的云端内容与用量；依法需保留的订单与支付记录按政策保存。仅保存在本机的轻应用与文件不随注销删除，需在应用内删除或卸载应用。',

  'help.article.account-permissions.title': '权限说明',
  'help.article.account-permissions.preview': '何时申请、拒绝后有什么影响',
  'help.article.account-permissions.body.cn':
    '相机：扫一扫与应用内拍照，使用对应功能时申请；拒绝后无法使用这两项。\n\n通知：任务与消息提醒，Android 13 及以上在首次需要时申请。\n\n联网：官方 AI、登录与支付等；可在设置 → 隐私 → 联网查看记录或暂时关闭连网。\n\n前台服务：创作任务在后台继续时保持运行。侧载安装包另有「安装应用」权限，用于应用内更新。相册通过系统照片选择器选取，无需读取相册权限。可在系统设置中修改各项权限。',
  'help.article.account-permissions.body.intl':
    '麦克风：语音听写等功能，在首次使用时申请；拒绝后无法使用听写。\n\n相机：扫一扫与应用内拍照，使用时申请。\n\n通知：在首次需要时申请。\n\n联网：官方 AI 与账号服务等；可在设置 → 隐私 → 联网查看或暂时关闭连网。\n\n相册多通过系统选择器选取，无需读取整个相册。可在系统设置中修改权限。',

  'help.article.account-privacy.title': '隐私与数据去向',
  'help.article.account-privacy.preview': '本机与线上分别保存什么',
  'help.article.account-privacy.body.cn':
    '轻应用及其数据默认保存在本机，不上传。登录后，账号资料、云备份、诊断与反馈等会发送到随造官方线上服务。\n\n「共享诊断」在设置 → 隐私 → 隐私与诊断，默认关闭。开启后才会发送脱敏的崩溃、报错和用量；「自动发送」与「共享会话内容」需在它开启后另行选择。关闭「共享诊断」后不再上传新的诊断，已上传的对话正文会被清除。已发送内容可在设置 → 隐私 → 隐私与诊断 → 已发给线上服务中删除。联网记录见设置 → 隐私 → 联网。',
  'help.article.account-privacy.body.intl':
    '轻应用及其数据默认保存在本机。登录后，账号资料、可选诊断与反馈等会发送到 Sepzok 官方服务（部署在你所使用版本的区域）。\n\n「共享诊断」在设置 → 隐私 → 隐私与诊断，默认关闭。关闭后不再上传新的诊断。已发送内容可在设置 → 隐私 → 隐私与诊断 → 已发给线上服务中删除。隐私权利（导出、限制、删除等）见https://en.sepzok.com/privacy-rights.en.html与设置中的相关入口。',

  'help.article.account-ai-content.title': 'AI 生成内容说明',
  'help.article.account-ai-content.preview': '准确性、标识与举报',
  'help.article.account-ai-content.body':
    '官方 AI 的输出可能不准确，不构成法律、医疗、财务等专业意见。对外发布或分享前请自行核对事实。\n\n公开传播 AI 生成内容时，请按相关规定进行标识。发现违法违规或侵权内容，可通过应用内「反馈与举报」提交，或发邮件至 contact@sepzok.com。',

  'help.article.account-report.title': '举报与投诉',
  'help.article.account-report.preview': '应用内入口与监管部门电话',
  'help.article.account-report.body.cn':
    '应用内：设置 → 帮助与反馈；或在创作预览「确认」旁、应用菜单、全屏运行页使用「反馈与举报」。侵权通知发 contact@sepzok.com。\n\n12377：网上违法和不良信息举报。12315：消费者投诉。12321：网络不良与垃圾信息受理。提交后可在「我的反馈」查看进度。',
  'help.article.account-report.body.intl':
    '应用内：设置 → 帮助与反馈；或在创作预览、应用菜单、全屏运行页使用「反馈与举报」。侵权与投诉可发 contact@sepzok.com。\n\n可向你所诉区域的数据保护或消费者监管机构投诉（例如欧盟 GDPR 下可向当地监管机构申诉）。进度在「我的反馈」查看。',

  'help.article.support-login.title': '验证码接收失败或登录失败',
  'help.article.support-login.preview': '短信、联网与版本',
  'help.article.support-login.preview.cn': '短信、联网与版本',
  'help.article.support-login.preview.intl': '邮箱验证码、联网与版本',
  'help.article.support-login.body.cn':
    '验证码接收失败：确认手机号填写正确、信号正常，等待约一分钟后点重新发送；仍失败请发 contact@sepzok.com，写明手机号与大致时间。\n\n登录失败：打开设置 → 隐私 → 联网，确认未关闭连网；关闭 VPN 后重试；更新到最新版后再登录。\n\n勿频繁重复发送验证码，以免触发限速。',
  'help.article.support-login.body.intl':
    '邮件验证码接收失败：检查垃圾邮件文件夹，确认邮箱拼写正确；等待几分钟后重试。\n\n登录失败：确认联网正常（设置 → 隐私 → 联网）；关闭 VPN；更新应用后重试。Google 或 Apple 登录失败时，确认已在系统中登录对应账号。\n\n仍失败请发 contact@sepzok.com，写明注册邮箱与大致时间。',

  'help.article.support-ai.title': '官方 AI 无响应或额度用尽',
  'help.article.support-ai.preview': '登录、联网与额度',
  'help.article.support-ai.body.cn':
    '先确认已登录随造账号，且设置 → 隐私 → 联网未关闭连网。\n\n若提示额度用尽：打开设置 → 账号查看「获取额度」一行，或设置 → AI 点「查看额度」购买或升级。\n\n长时间无响应：强制停止应用后重新打开；仍失败请在设置 → 帮助与反馈附上时间与操作步骤。',
  'help.article.support-ai.body.intl':
    '先确认已登录，且设置 → 隐私 → 联网未关闭连网。\n\n若提示额度用尽：在设置 → 账号或设置 → AI 查看剩余额度并按页面购买或升级。\n\n长时间无响应：强制停止后重开应用；仍失败请在设置 → 帮助与反馈附上时间与步骤。',

  'help.article.support-payment.title': '支付后未到账',
  'help.article.support-payment.preview': '等待、核对与申诉',
  'help.article.support-payment.body.cn':
    '付款成功后，先在设置 → 账号确认套餐与额度是否已更新；等待数分钟后下拉刷新账号页。\n\n仍无变化：发邮件至 contact@sepzok.com，写明随造账号手机号、支付渠道（支付宝）、订单号或扣款日期。勿在未确认失败前重复付款。\n\n应用商店内购按商店账单与退款规则处理。',
  'help.article.support-payment.body.intl':
    '付款后先在设置 → 账号确认套餐或额度；等待数分钟并刷新页面。\n\n仍无变化：发 contact@sepzok.com，写明账单邮箱与扣款日期，或按 Paddle 收据向 Paddle 查询。勿重复付款。\n\nApp Store 或 Google Play 购买以商店记录为准。',

  'help.article.support-restore.title': '应用启动失败或数据丢失',
  'help.article.support-restore.preview': PERSONAL_WEB
    ? '重新打开随造，查看回收站'
    : '重启、重装与备份',
  'help.article.support-restore.body.cn':
    PERSONAL_WEB
      ? '请关闭随造后重新打开。如果找不到作品，请查看应用库中的「回收站」。\n\n作品保存在本机，请勿卸载随造或清除应用数据。如仍有问题，请联系 contact@sepzok.com。'
      : '应用启动失败：在系统设置中强制停止随造后重新打开；仍失败可卸载重装（会清除本机应用库数据）。\n\n恢复数据：若曾上传云备份，登录后在设置 → 数据 → 云备份选择恢复；或从设置 → 数据 → 本地数据导入之前的导出文件。\n\n重装前请先导出本地数据或确认云备份可用。',
  'help.article.support-restore.body.intl':
    PERSONAL_WEB
      ? '请关闭随造后重新打开。如果找不到作品，请查看应用库中的「回收站」。\n\n作品保存在本机，请勿卸载随造或清除应用数据。如仍有问题，请联系 contact@sepzok.com。'
      : '应用启动失败：强制停止后重新打开；仍失败可卸载重装（会清除本机应用库）。\n\n恢复数据：在设置 → 数据 → 本地数据导入此前导出的备份文件（本版本无官方云备份时以此为主）。\n\n重装前请先导出本地数据文件并妥善保存。',

  'help.article.support-contact.title': '联系我们',
  'help.article.support-contact.preview': '邮箱、应用内反馈与进度',
  'help.article.support-contact.body.cn':
    '邮箱 contact@sepzok.com，用于隐私咨询、投诉、退款与侵权通知。\n\n应用内：设置 → 帮助与反馈描述问题，可附运行记录（经你确认后发送）。处理进度在「我的反馈」查看。\n\n一般咨询我们会在 15 个工作日内回复邮件。',
  'help.article.support-contact.body.intl':
    '邮箱 contact@sepzok.com，用于隐私、投诉、退款与侵权通知。\n\n应用内：设置 → 帮助与反馈；进度在「我的反馈」。隐私权利请求亦可使用https://en.sepzok.com/privacy-rights.en.html所列方式。\n\n我们会在合理期限内回复邮件。',

  'help.article.more-look.title': '显示与主题',
  'help.article.more-look.preview': '浅色深色、颜色和语言',
  'help.article.more-look.body':
    '设置 → 显示：浅色、深色或跟随系统。\n\n设置 → 主题：换首页颜色、图标和套装。\n\n语言在设置的外观分组里，改完立即生效。',

  'help.article.more-audit.title': '联网记录',
  'help.article.more-audit.preview': '查看联网请求，必要时关闭连网',
  'help.article.more-audit.body':
    '设置 → 隐私 → 联网：查看最近发出的联网请求，也可暂时关闭连网。\n\n本机服务的调用记录另在设置 → 开发者选项中。\n\n日常使用无需打开，排查问题时再查看。',

  'help.article.more-developer.title': '开发者选项',
  'help.article.more-developer.preview': '会话详情和调试开关',
  'help.article.more-developer.body':
    '设置 → 开发者选项 → 开发调试：会话详情、调试开关，以及创作实验（并行改文件、后台预览任务、制作中发送判断、只读探索、思考模式、边写边显示、立体游戏）。创作实验的开关仅在此处提供。\n\n在「跨应用代码参考」中，可撤销创作助手打开应用或总结代码的授权。\n\n日常使用无需打开，排查问题时再查看。',
}
