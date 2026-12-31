import { authored } from './collection.ts'

/** Promo-film apps. 制作 plays the recorded run for these ids. */
const recordings = [
  {
    replayId: 'promo-s1-rest',
    nameZh: '组间计时',
    nameEn: 'Rest timer',
    summaryZh: '休息 90 秒，最后 10 秒语音倒数。',
    summaryEn: '90-second rest with audio cues.',
    promptZh: '组间休息一分半，到点震一下，最后十秒报数',
    promptEn:
      'Rest ninety seconds between sets, vibrate at the end, and count the last ten seconds.',
    preview: 'rest',
    icon: 'bell',
    background: '#307865',
  },
  {
    replayId: 'promo-s2-whack',
    nameZh: '单词打地鼠',
    nameEn: 'Word mole',
    summaryZh: '看单词打地鼠，结束后复习错词。',
    summaryEn: 'Match words and review misses.',
    promptZh: '把词表做成打地鼠，地鼠举中文，点对的英文，三分钟停，结束列出打中与错词。不联网。',
    promptEn:
      'Turn a word list into whack-a-mole: the mole shows Chinese, tap the matching English, stop at three minutes, then list hits and misses. Stay offline.',
    preview: 'whack',
    icon: 'chat',
    background: '#975a23',
  },
  {
    replayId: 'promo-s3-ledger',
    nameZh: '记花销',
    nameEn: 'Spending log',
    summaryZh: '按月查看分类支出。',
    summaryEn: 'Track expenses by category.',
    promptZh: '做一个记花销：能分类记账。',
    promptEn: 'A spending log with categories.',
    preview: 'ledger',
    icon: 'wallet',
    background: '#24558d',
  },
  {
    replayId: 'promo-s4-list',
    nameZh: '购物清单',
    nameEn: 'Shopping list',
    summaryZh: '按清单购物，买完打勾。',
    summaryEn: 'List groceries and tick off purchases.',
    promptZh:
      '做一个购物清单，自己就能用。勾掉带价格的一行后，推到记花销里记一笔；清单顶上显示记花销里本周已记的合计，回到清单时刷新。没装记花销时清单照常用，合计不显示，也不报错。先放一行「牛奶 12」。',
    promptEn:
      "A shopping list that works on its own. Checking off a priced row adds that row to the spending log. The top of the list shows this week's total from the spending log and refreshes when you return. Without the spending log the list works as usual, the total is hidden, and there is no error. Start with Milk 12.",
    preview: 'list',
    icon: 'cart',
    background: '#447739',
  },
] as const

export const templates = [...authored.slice(0, 4), ...recordings, ...authored.slice(4)]
