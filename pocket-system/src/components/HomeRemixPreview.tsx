import type { HomeRemixPreviewKind } from '../lib/createGuide/homeRemix.ts'

const TILES = ['2', '4', '8', '16', '2', '4', '', '8', '4', '', '2', '32', '', '2', '4', '']

export function HomeRemixPreview({
  kind,
  locale,
}: {
  kind: HomeRemixPreviewKind
  locale: 'zh-CN' | 'en'
}) {
  const zh = locale !== 'en'
  if (kind === 'rest') {
    return (
      <svg data-preview="rest" viewBox="0 0 160 160" width="100%" height="100%" textAnchor="middle">
        <rect width="160" height="160" fill="#e1f2e9" />
        <circle cx="80" cy="80" r="59" fill="#f4fbf6" stroke="#28755b" strokeWidth="8" />
        <text x="80" y="83" fontSize="36" fontWeight="700" fill="#1d3a2d">1:30</text>
        <text x="80" y="105" fontSize="14" fill="#28755b">{zh ? '组间休息' : 'Rest'}</text>
      </svg>
    )
  }
  if (kind === 'whack') {
    const words = zh ? ['梨', '苹果', '橙子'] : ['train', 'apple', 'quiet']
    return (
      <svg data-preview="whack" viewBox="0 0 160 160" width="100%" height="100%" textAnchor="middle">
        <rect width="160" height="160" fill="#fae8cd" />
        <text x="80" y="34" fill="#543624" fontWeight="700" fontSize="22">
          {zh ? 'apple' : '苹果'}
        </text>
        {words.map((word, i) => (
          <g key={word} transform={`translate(${30 + i * 50} ${i === 1 ? 82 : 119})`}>
            <ellipse cy="13" rx="23" ry="7" fill="#bf895d" />
            <g fill="#995d39">
              <circle cx="-12" cy="-10" r="5" />
              <circle cx="12" cy="-10" r="5" />
              <path d="M-16 12V0a16 16 0 0 1 32 0v12q-16 7-32 0" />
            </g>
            <circle cx="-6" cy="-3" r="2" />
            <circle cx="6" cy="-3" r="2" />
            <ellipse cy="5" rx="7" ry="5" fill="#ffd7ab" />
            <ellipse cy="3" rx="3" ry="2" fill="#543624" />
            <rect x="-24" y="12" width="48" height="22" rx="6" fill="#fff8e8" />
            <text y="28" fontSize={zh ? 14 : 13} fontWeight="600" fill="#543624">{word}</text>
          </g>
        ))}
      </svg>
    )
  }
  if (kind === 'ledger') {
    return (
      <div className="remix-shot remix-shot--ledger" data-preview="ledger">
        <p className="remix-shot-kicker">{zh ? '本月支出' : 'This month'}</p>
        <p className="remix-shot-sum">{zh ? '¥186' : '$186.00'}</p>
        <ul className="remix-shot-rows">
          <li>
            <span>{zh ? '餐饮' : 'Food'}</span>
            <span>108</span>
          </li>
          <li>
            <span>{zh ? '交通' : 'Transit'}</span>
            <span>46</span>
          </li>
          <li>
            <span>{zh ? '其他' : 'Other'}</span>
            <span>32</span>
          </li>
        </ul>
      </div>
    )
  }
  if (kind === 'list') {
    return (
      <div className="remix-shot remix-shot--list" data-preview="list">
        <p className="remix-shot-kicker">{zh ? '本周已记' : 'This week'}</p>
        <p className="remix-shot-sum">{zh ? '¥12' : '12'}</p>
        <ul className="remix-shot-rows remix-shot-checks">
          <li className="is-done">
            <span className="remix-shot-check" aria-hidden="true" />
            <span>{zh ? '牛奶' : 'Milk'}</span>
            <span>12</span>
          </li>
          <li>
            <span className="remix-shot-check" aria-hidden="true" />
            <span>{zh ? '鸡蛋' : 'Eggs'}</span>
            <span>8</span>
          </li>
          <li>
            <span className="remix-shot-check" aria-hidden="true" />
            <span>{zh ? '面包' : 'Bread'}</span>
            <span />
          </li>
        </ul>
      </div>
    )
  }
  if (kind === 'water') {
    return (
      <div className="remix-shot remix-shot--water" data-preview="water">
        <p className="remix-shot-kicker">{zh ? '今日' : 'Today'}</p>
        <p className="remix-shot-sum">5 / 8</p>
        <div className="remix-shot-cups">
          {Array.from({ length: 8 }, (_, i) => (
            <span key={i} className={i < 5 ? 'is-on' : ''} />
          ))}
        </div>
      </div>
    )
  }
  if (kind === 'tiles') {
    return (
      <div className="remix-shot remix-shot--tiles" data-preview="tiles">
        <div className="remix-shot-grid">
          {TILES.map((cell, i) => (
            <span key={i} data-n={cell || '0'}>
              {cell}
            </span>
          ))}
        </div>
      </div>
    )
  }
  if (kind === 'countdown') {
    return (
      <div className="remix-shot remix-shot--countdown" data-preview="countdown">
        <p className="remix-shot-kicker">{zh ? '毕业' : 'Grad'}</p>
        <p className="remix-shot-hero">12</p>
        <p className="remix-shot-unit">{zh ? '天' : 'days'}</p>
      </div>
    )
  }
  if (kind === 'dots') {
    const filled = new Set([0, 1, 3, 7, 8, 10, 14, 15, 17, 21])
    return (
      <div className="remix-shot remix-shot--dots" data-preview="dots">
        <p className="remix-shot-kicker">{zh ? '早起' : 'Rise'}</p>
        <div className="remix-shot-dots">
          {Array.from({ length: 28 }, (_, i) => (
            <span key={i} className={filled.has(i) ? 'is-on' : ''} />
          ))}
        </div>
      </div>
    )
  }
  if (kind === 'timer') {
    return (
      <div className="remix-shot remix-shot--timer" data-preview="timer">
        <span className="remix-shot-ring">25</span>
        <p className="remix-shot-kicker">{zh ? '专注' : 'Focus'}</p>
      </div>
    )
  }
  if (kind === 'journal') {
    return (
      <div className="remix-shot remix-shot--journal" data-preview="journal">
        <p className="remix-shot-kicker">{zh ? '周四' : 'Thu'}</p>
        <p className="remix-shot-note">
          {zh ? '下午把草稿收好了。' : 'Put the draft away.'}
        </p>
        <div className="remix-shot-chips">
          <span>{zh ? '平静' : 'Calm'}</span>
          <span className="is-on">{zh ? '专注' : 'Focus'}</span>
        </div>
      </div>
    )
  }
  return (
    <div className="remix-shot remix-shot--fitness" data-preview="fitness">
      <p className="remix-shot-kicker">{zh ? '深蹲' : 'Squat'}</p>
      <p className="remix-shot-sum">3 × 12</p>
      <div className="remix-shot-heat">
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className={i >= 2 && i <= 5 ? 'is-on' : ''} />
        ))}
      </div>
    </div>
  )
}
