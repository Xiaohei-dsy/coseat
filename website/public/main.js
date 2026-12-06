;(() => {
  const REPO = 'Xiaohei-dsy/coseat'
  const DL = `https://github.com/${REPO}/releases/latest/download/`
  const RELEASES = `https://github.com/${REPO}/releases`
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const MARK = {
    gemini:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5c1 4.4 4.1 7.5 8.5 8.5-4.4 1-7.5 4.1-8.5 8.5-1-4.4-4.1-7.5-8.5-8.5 4.4-1 7.5-4.1 8.5-8.5Z" fill="currentColor"/></svg>',
    codex:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9.5 9.5 7 12l2.5 2.5m5-5L17 12l-2.5 2.5m-1.8-5.3-1.4 5.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    claude:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.8v16.4M3.8 12h16.4M6.2 6.2l11.6 11.6m0-11.6L6.2 17.8" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/></svg>',
    grok: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6.8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5.5 18.5 18.5 5.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
  }

  const AGENTS = {
    you: { zh: '你', en: 'You', mono: { zh: '你', en: 'Me' }, color: 'var(--a-you)' },
    gemini: { zh: 'Gemini', en: 'Gemini', mono: 'Ge', color: 'var(--a-gemini)' },
    codex: { zh: 'Codex', en: 'Codex', mono: 'Cx', color: 'var(--a-codex)' },
    claude: { zh: 'Claude Code', en: 'Claude Code', mono: 'Cl', color: 'var(--a-claude)' },
    grok: { zh: 'Grok', en: 'Grok', mono: 'Gk', color: 'var(--a-grok)' }
  }
  const ROLES = {
    zh: { gemini: '可观测性', codex: '补丁与单测', claude: '根因与评审', grok: '社区舆情' },
    en: {
      gemini: 'Observability',
      codex: 'Patches & tests',
      claude: 'Root cause & review',
      grok: 'Social signal'
    }
  }

  const EN = {
    skip: 'Skip to content',
    navLabel: 'Main',
    'nav.modes': 'Routing',
    'nav.seats': 'Assistants',
    'nav.safety': 'Permissions',
    'nav.faq': 'FAQ',
    'nav.download': 'Download',
    'hero.title': 'All your AI assistants,<br />one group chat.',
    'hero.lede':
      'Add Claude Code, Codex, Gemini, Grok and more as contacts. Start a group, say one sentence, and Coseat decides who answers and in what order, then drops the results into the group’s shared folder.',
    'dl.primary': 'Download for macOS',
    'dl.arch': 'Apple Silicon',
    'dl.intel': 'Intel',
    'dl.others': 'Windows / Linux',
    'dl.trust': 'Signed with Developer ID and notarized by Apple · macOS 13.4+',
    'dl.intelLong': 'Intel Mac version',
    'dl.all': 'All releases',
    'chat.aria': 'Coseat group chat demo (example conversation)',
    'chat.group': 'Payment gateway incident',
    'chat.example': 'Example',
    'chat.mode': 'Smart routing',
    'chat.members': 'Group members',
    'chat.placeholder': 'Message, @ to mention an assistant',
    'chat.replay': 'Replay',
    'shift.title':
      'Most AI tools are <span class="strike">one person, one assistant</span>.<br />Real work needs a crew.',
    'shift.body':
      'Someone researches, someone writes the code, someone reviews it, someone watches the metrics. Coseat turns that into something you already know how to use: a chat app. Conversation list, contacts, unread badges, quoted replies, read receipts, reactions, threads. All of it.',
    'modes.title': 'Say it plainly. Coseat hands out the work.',
    'modes.body':
      'Every group has a reply mode. The same message gets a different response in each.',
    'modes.tablist': 'Group reply modes',
    'modes.all': 'Everyone replies',
    'modes.mention': 'Only when @-mentioned',
    'modes.smart': 'Smart routing',
    'relay.title': '@ two assistants,<br />get the order right.',
    'relay.body':
      'Mention <code>@Codex</code> and <code>@Claude Code</code> in one message and Coseat spots the dependency: patch first, review second. Each step’s status sits under the message, and you can stop any one assistant without stopping the rest.',
    'relay.aria': 'Sequential relay example',
    'relay.s1': '“Have Claude review it when done”',
    'relay.s2': 'Codex writes the patch and concurrency tests',
    'relay.s3': 'Claude Code picks it up for review',
    'shot.eng':
      'A sequential relay status line reads Codex ✓ → Claude Code ✓, with the group details drawer open',
    'seats.title': 'Local, remote and cloud,<br />at one table.',
    'seats.body':
      'It doesn’t matter where an assistant runs. Once it’s in, it’s a teammate in the group.',
    'seats.local': 'Local CLIs',
    'seats.localHow':
      'The hub detects 22 CLI assistants on your machine and installs missing ones in one click.',
    'seats.more': 'and more',
    'seats.remote': 'Remote machines',
    'seats.remoteHow':
      'Run a zero-dependency <code>cli-daemon.mjs</code> on another machine and enter a one-time pairing code.',
    'seats.cloud': 'Cloud bots',
    'seats.cloudHow':
      'Pair with a code; messages flow through webhook wake-ups, scheduled polling or SSE.',
    'seats.flow': 'Self-hosted & workflows',
    'seats.flowHow':
      'A standard <code>/api/v1/*</code> gateway protocol with a <code>/skill.md</code> guide. Any HTTP service can take a seat.',
    'seats.any': 'Any webhook / SSE',
    'safety.title': 'One shared folder per group. One key per assistant.',
    'safety.body':
      'Each group’s shared folder is isolated, and you can link any local project, Git or not. Access is granted per group × assistant.',
    'safety.none': 'No file access, chat only',
    'safety.readonly': 'Can read, can’t change',
    'safety.propose': 'Proposes changes; nothing lands until you approve',
    'safety.direct': 'Writes directly; every change can be undone in one click',
    'safety.blocked': 'At every level, these are blocked:',
    'safety.b1': 'path traversal',
    'safety.b2': 'symlink escape',
    'safety.b3': 'secrets',
    'safety.b4': 'private keys',
    'gallery.title': 'Three example groups, ready on first launch.',
    'gallery.body':
      'No sign-in, no Git repo needed. Watch a crew of assistants work first, then start your own group.',
    'gallery.tablist': 'Screenshots',
    'gallery.t1': 'E-commerce',
    'gallery.t2': 'Stock analysis',
    'gallery.t3': 'Incident',
    'gallery.t4': 'Assistant hub',
    'gallery.workbench':
      'Want to take the wheel? Switch to the full developer workbench in one keystroke. Terminals, worktrees, the editor and diff review are all still there.',
    'faq.title': 'Questions',
    'faq.q1': 'Is it free?',
    'faq.a1':
      'Coseat is open source under the MIT license and the desktop app is free. Each assistant (Claude Code, Codex and so on) bills the way it normally does.',
    'faq.q2': 'Do I have to sign in?',
    'faq.a2':
      'No. Local assistants work on first launch without an account. Signing in unlocks hosted smart routing and cloud collaboration.',
    'faq.q3': 'Does my code get uploaded?',
    'faq.a3':
      'Local CLI assistants run on your machine and files stay local. Only remote or cloud assistants you connect can reach the group’s shared folder, and only within the permission you grant.',
    'faq.q4': 'How does it relate to Orca?',
    'faq.a4':
      'Coseat is built on <a href="https://github.com/stablyai/orca" rel="noopener">Orca</a>, keeping its multi-agent runtime, terminals and worktrees, and adds a chat-first collaboration layer on top. The two use different app IDs and can be installed side by side.',
    'faq.q5': 'What about Windows and Linux?',
    'faq.a5':
      'Installers are on <a href="https://github.com/Xiaohei-dsy/coseat/releases" rel="noopener">GitHub Releases</a>. The macOS version is the most complete today.',
    'faq.q6': 'Apple Silicon or Intel?',
    'faq.a6':
      'Open the Apple menu → About This Mac. If the chip says Apple M-series, pick Apple Silicon; if it says Intel, pick the Intel version.',
    'close.title': 'Save your assistants a seat.',
    'foot.credit':
      'Built on <a href="https://github.com/stablyai/orca" rel="noopener">Orca</a> · MIT License'
  }

  const CHAT = {
    zh: [
      { t: 'user', text: '结账接口 P99 突然飙到 1.4s，大家帮忙看看？' },
      { t: 'sys', html: '智能路由 → <b>Gemini</b>、<b>Claude Code</b>' },
      {
        t: 'agent',
        who: 'gemini',
        thinking: '采样 P99 指标与 504 日志…',
        text: '504 全部集中在重试幂等订单的尾部请求，DB 连接池占用 96%。'
      },
      {
        t: 'agent',
        who: 'claude',
        thinking: '追踪慢查询与事务锁链…',
        text: '根因是风控 RPC 在事务里同步等待，一直占着连接。建议把风控校验移出事务。'
      },
      { t: 'user', text: '@Codex 把风控校验移出事务并补并发单测，改完 @Claude Code 审一下。' },
      { t: 'sys', html: '顺序接力：<b>Codex</b> → <b>Claude Code</b>' },
      {
        t: 'agent',
        who: 'codex',
        thinking: '编写补丁并运行 18 组并发单测…',
        text: '补丁完成，18/18 并发单测通过。本地压测 P99 1420ms → 145ms。',
        file: 'patches/checkout-tx-split.diff'
      },
      {
        t: 'agent',
        who: 'claude',
        thinking: '审查 Diff 与幂等边界条件…',
        text: '审完了，幂等键和超时边界都覆盖到了，可以先放 10% 灰度。'
      },
      {
        t: 'sys',
        html: '顺序接力：Codex <span class="ok">✓</span> → Claude Code <span class="ok">✓</span>'
      }
    ],
    en: [
      { t: 'user', text: 'Checkout P99 just jumped to 1.4s. Can you all take a look?' },
      { t: 'sys', html: 'Smart routing → <b>Gemini</b>, <b>Claude Code</b>' },
      {
        t: 'agent',
        who: 'gemini',
        thinking: 'Sampling P99 metrics & 504 logs…',
        text: 'Every 504 is a tail request retrying an idempotent order. DB pool is at 96%.'
      },
      {
        t: 'agent',
        who: 'claude',
        thinking: 'Tracing slow queries & transaction locks…',
        text: 'Root cause: the fraud RPC waits inside the transaction and holds the connection. Move the check out.'
      },
      {
        t: 'user',
        text: '@Codex move the fraud check out of the transaction and add concurrency tests, then @Claude Code review it.'
      },
      { t: 'sys', html: 'Relay: <b>Codex</b> → <b>Claude Code</b>' },
      {
        t: 'agent',
        who: 'codex',
        thinking: 'Writing patch & running 18 concurrency tests…',
        text: 'Patch done, 18/18 concurrency tests pass. Local load test P99 1420ms → 145ms.',
        file: 'patches/checkout-tx-split.diff'
      },
      {
        t: 'agent',
        who: 'claude',
        thinking: 'Reviewing diff & idempotency edge cases…',
        text: 'Reviewed. Idempotency keys and timeouts are covered. Safe for a 10% canary.'
      },
      {
        t: 'sys',
        html: 'Relay: Codex <span class="ok">✓</span> → Claude Code <span class="ok">✓</span>'
      }
    ]
  }

  const MODES = {
    zh: {
      all: {
        prompt: '这个版本能发布吗？',
        note: '全员回复：群里每位助手都会作答。',
        rows: [
          ['gemini', '过去 24 小时告警平稳，P99 在阈值内。'],
          ['codex', '单测和并发测试全部通过。'],
          ['claude', 'Diff 里有一处重试逻辑建议再看一眼，不阻塞发布。'],
          ['grok', '社区里没有相关故障反馈。']
        ]
      },
      mention: {
        prompt: '@Codex 这个版本能发布吗？',
        note: '仅被 @ 时：只有被点名的助手回答，其他人安静。',
        rows: [
          ['codex', '单测和并发测试全部通过，构建产物已签名，可以发。'],
          ['gemini', null],
          ['claude', null],
          ['grok', null]
        ]
      },
      smart: {
        prompt: '这个版本能发布吗？',
        note: '智能路由：根据成员职责与上下文，挑出 0~N 位最合适的助手。',
        rows: [
          ['claude', '我负责发布前评审：Diff 已审，边界条件 OK。', '职责匹配：发布前检查'],
          ['gemini', '告警与灰度指标正常，建议先放 10%。', '职责匹配：灰度风控'],
          ['codex', null],
          ['grok', null]
        ]
      },
      silent: '没被点到，保持安静'
    },
    en: {
      all: {
        prompt: 'Is this build ready to ship?',
        note: 'Everyone replies: every assistant in the group answers.',
        rows: [
          ['gemini', 'Alerts have been flat for 24h. P99 is within threshold.'],
          ['codex', 'Unit and concurrency tests all pass.'],
          ['claude', 'One retry path in the diff is worth a second look. Not a blocker.'],
          ['grok', 'No related incident chatter in the community.']
        ]
      },
      mention: {
        prompt: '@Codex is this build ready to ship?',
        note: 'Only when @-mentioned: just the named assistant answers.',
        rows: [
          ['codex', 'All tests pass and the build is signed. Good to go.'],
          ['gemini', null],
          ['claude', null],
          ['grok', null]
        ]
      },
      smart: {
        prompt: 'Is this build ready to ship?',
        note: 'Smart routing: picks the 0–N best-suited assistants from their roles and the context.',
        rows: [
          [
            'claude',
            'Pre-release review is mine: diff reviewed, edge cases OK.',
            'Role match: pre-release review'
          ],
          [
            'gemini',
            'Alerts and canary metrics look healthy. Start at 10%.',
            'Role match: canary risk'
          ],
          ['codex', null],
          ['grok', null]
        ]
      },
      silent: 'Not picked, stays quiet'
    }
  }

  const SHOTS = {
    zh: {
      ecommerce: [
        '网店选品团队：智能路由把需求分给 Grok（社媒舆情）、Gemini（搜索趋势）和 Claude Code（竞品定价）',
        '网店选品团队示例群：智能路由将需求分派给 Grok、Gemini 和 Claude Code'
      ],
      stock: [
        '股票分析小组：Gemini 读财报，Grok 看情绪，Codex 跑数据出图',
        '股票分析小组示例：Gemini 梳理财报，Grok 汇总社区情绪，Codex 出图'
      ],
      'eng-drawer': [
        '支付网关线上攻坚：Codex 写补丁、Claude Code 接力审代码，右侧是群成员与共享文件',
        '顺序接力状态行显示 Codex ✓ → Claude Code ✓，右侧为群详情抽屉'
      ],
      hub: [
        '统一接入中心：自动探测本机 CLI，未安装的一键安装',
        '接入助手面板：显示 22 种本地 CLI 助手的就绪与安装状态'
      ]
    },
    en: {
      ecommerce: [
        'E-commerce team: smart routing splits the ask between Grok (social), Gemini (search trends) and Claude Code (pricing)',
        'E-commerce Team example: smart routing dispatches a request to Grok, Gemini, and Claude Code'
      ],
      stock: [
        'Stock analysis team: Gemini reads earnings, Grok tracks sentiment, Codex runs the numbers',
        'Stock Analysis Team example: Gemini reviews earnings, Grok sums up sentiment, Codex charts the data'
      ],
      'eng-drawer': [
        'Payment incident: Codex patches, Claude Code reviews; members and shared files on the right',
        'A sequential relay status line reads Codex ✓ → Claude Code ✓, with the group details drawer open'
      ],
      hub: [
        'Assistant hub: detects local CLIs and installs missing ones in one click',
        'Add Assistant panel showing the ready and install state of 22 local CLI assistants'
      ]
    }
  }

  const ICON_ROUTE =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3v6a6 6 0 0 0 6 6h6m0 0-3-3m3 3-3 3M6 21v-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  const ICON_FILE =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2.5h8l5 5V20a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 20V4a1.5 1.5 0 0 1 1-1.5Zm7.5 1.5v4.5H18"/></svg>'
  const ICON_SPIN =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-dasharray="32 22" stroke-linecap="round"/></svg>'

  const $ = (s, r = document) => r.querySelector(s)
  const $$ = (s, r = document) => [...r.querySelectorAll(s)]
  const esc = (s) =>
    s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const name = (id, lang) => AGENTS[id][lang]
  const mono = (id, lang) =>
    typeof AGENTS[id].mono === 'string' ? AGENTS[id].mono : AGENTS[id].mono[lang]
  const avatar = (id, lang, sm) =>
    `<span class="avatar${sm ? ' avatar--sm' : ''}" style="--c:${AGENTS[id].color}" aria-hidden="true">${
      MARK[id] || mono(id, lang)
    }</span>`
  const withMentions = (text) =>
    esc(text).replace(/@(Codex|Claude Code|Gemini|Grok)/g, '<span class="mention">@$1</span>')

  // ---------- i18n ----------
  const ZH = {}
  const capture = () => {
    $$('[data-i18n]').forEach((el) => (ZH[el.dataset.i18n] = el.textContent.trim()))
    $$('[data-i18n-html]').forEach((el) => (ZH[el.dataset.i18nHtml] = el.innerHTML.trim()))
    $$('[data-i18n-aria]').forEach(
      (el) => (ZH[el.dataset.i18nAria] = el.getAttribute('aria-label'))
    )
    $$('[data-i18n-alt]').forEach((el) => (ZH[el.dataset.i18nAlt] = el.getAttribute('alt')))
    $$('[data-i18n-placeholder]').forEach(
      (el) => (ZH[el.dataset.i18nPlaceholder] = el.dataset.placeholder)
    )
    ZH.__title = document.title
  }

  let lang = 'zh'
  const pickLang = () => {
    const q = new URLSearchParams(location.search).get('lang')
    if (q === 'en' || q === 'zh') {
      return q
    }
    const saved = localStorage.getItem('coseat-lang')
    if (saved === 'en' || saved === 'zh') {
      return saved
    }
    return (navigator.language || '').toLowerCase().startsWith('zh') ? 'zh' : 'en'
  }

  const applyLang = (next) => {
    lang = next
    const d = next === 'en' ? EN : ZH
    document.documentElement.lang = next === 'en' ? 'en' : 'zh-CN'
    document.title = next === 'en' ? 'Coseat: all your AI assistants in one group chat' : ZH.__title
    $$('[data-i18n]').forEach(
      (el) => d[el.dataset.i18n] != null && (el.textContent = d[el.dataset.i18n])
    )
    $$('[data-i18n-html]').forEach(
      (el) => d[el.dataset.i18nHtml] != null && (el.innerHTML = d[el.dataset.i18nHtml])
    )
    $$('[data-i18n-aria]').forEach(
      (el) =>
        d[el.dataset.i18nAria] != null && el.setAttribute('aria-label', d[el.dataset.i18nAria])
    )
    $$('[data-i18n-alt]').forEach(
      (el) => d[el.dataset.i18nAlt] != null && el.setAttribute('alt', d[el.dataset.i18nAlt])
    )
    $$('[data-i18n-placeholder]').forEach(
      (el) =>
        d[el.dataset.i18nPlaceholder] != null &&
        (el.dataset.placeholder = d[el.dataset.i18nPlaceholder])
    )
    $$('[data-shot]').forEach((img) => (img.src = `/assets/shots/${img.dataset.shot}-${next}.webp`))
    const t = $('[data-lang-toggle]')
    t.textContent = next === 'en' ? '中文' : 'EN'
    t.setAttribute('aria-label', next === 'en' ? '切换到中文' : 'Switch to English')
    setupDownloads()
    renderMode(currentMode)
    showShot(currentShot)
    chat.restart()
  }

  // ---------- downloads ----------
  const platform = () => {
    const p = (navigator.userAgentData?.platform || navigator.platform || '').toLowerCase()
    if (p.includes('win')) {
      return 'win'
    }
    if (p.includes('linux') || /android/i.test(navigator.userAgent)) {
      return 'linux'
    }
    return 'mac'
  }

  const setupDownloads = () => {
    const os = platform()
    const setMacArch = (isIntel) => {
      const primaryFile = isIntel ? 'coseat-macos-x64.dmg' : 'coseat-macos-arm64.dmg'
      const altFile = isIntel ? 'coseat-macos-arm64.dmg' : 'coseat-macos-x64.dmg'
      $$('[data-dl="primary"]').forEach((a) => (a.href = DL + primaryFile))
      $$('[data-dl="alt"]').forEach((a) => {
        a.href = DL + altFile
        const isLong = a.dataset.i18n === 'dl.intelLong'
        a.textContent = isIntel
          ? lang === 'en'
            ? isLong
              ? 'Apple Silicon version'
              : 'Apple Silicon'
            : isLong
              ? 'Apple Silicon 版'
              : 'Apple Silicon 版'
          : lang === 'en'
            ? isLong
              ? 'Intel Mac version'
              : 'Intel'
            : isLong
              ? 'Intel 芯片版'
              : 'Intel 版'
      })
      const archEl = $('[data-dl-primary-arch]')
      if (archEl) {
        archEl.textContent = isIntel ? 'Intel' : 'Apple Silicon'
      }
    }

    if (os === 'mac') {
      setMacArch(false)
      if (navigator.userAgentData?.getHighEntropyValues) {
        navigator.userAgentData
          .getHighEntropyValues(['architecture'])
          .then(({ architecture }) => {
            if (architecture === 'x86') {
              setMacArch(true)
            }
          })
          .catch(() => {})
      }
    } else {
      $$('[data-dl="primary"]').forEach((a) => {
        const label = $('[data-dl-label]', a)
        a.href = RELEASES
        label.textContent =
          lang === 'en'
            ? `Download for ${os === 'win' ? 'Windows' : 'Linux'}`
            : `下载 ${os === 'win' ? 'Windows' : 'Linux'} 版`
      })
    }
  }

  const loadVersion = () => {
    fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' }
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((rel) => {
        if (!rel?.tag_name) {
          return
        }
        const el = $('[data-release-version]')
        el.textContent = rel.tag_name
        el.hidden = false
      })
      .catch(() => {})
  }

  // ---------- chat demo ----------
  const chat = (() => {
    const log = $('[data-chat-log]')
    const seatsEl = $('[data-seats]')
    const composer = $('[data-composer]')
    const replay = $('[data-chat-replay]')
    const SEATS = ['you', 'gemini', 'codex', 'claude']
    let run = 0
    let visible = true
    let waiters = []

    const sleep = (ms, id) =>
      new Promise((res, rej) => {
        const tick = () => (id !== run ? rej(new Error('stop')) : res())
        const wait = () =>
          visible ? setTimeout(tick, ms) : waiters.push(() => setTimeout(tick, ms))
        wait()
      })

    const renderSeats = () => {
      seatsEl.innerHTML = SEATS.map(
        (id) =>
          `<li class="seat" data-seat="${id}">${avatar(id, lang)}<span>${esc(name(id, lang))}</span></li>`
      ).join('')
    }
    const seat = (id, state) => {
      const el = $(`[data-seat="${id}"]`, seatsEl)
      if (!el) {
        return
      }
      if (state) {
        el.dataset.state = state
      } else {
        delete el.dataset.state
      }
    }

    const add = (html) => {
      log.insertAdjacentHTML('beforeend', html)
      while (log.children.length > 7) {
        log.firstElementChild.remove()
      }
      return log.lastElementChild
    }

    const msgHTML = (step) => {
      if (step.t === 'sys') {
        return `<div class="sys">${ICON_ROUTE}<span>${step.html}</span></div>`
      }
      if (step.t === 'user') {
        return `<div class="msg msg--you"><div class="msg__body"><div class="bubble">${withMentions(step.text)}</div></div></div>`
      }
      const file = step.file ? `<div class="file">${ICON_FILE}${esc(step.file)}</div>` : ''
      return `<div class="msg">${avatar(step.who, lang, true)}<div class="msg__body"><div class="msg__who">${esc(
        name(step.who, lang)
      )}<small>${esc(ROLES[lang][step.who])}</small></div><div class="bubble">${esc(step.text)}</div>${file}</div></div>`
    }

    const play = async (id, startIndex = 0) => {
      const script = CHAT[lang]
      for (let idx = startIndex; idx < script.length; idx++) {
        const step = script[idx]
        if (step.t === 'user') {
          seat('you', 'typing')
          composer.dataset.typing = ''
          const chars = [...step.text]
          for (let i = 0; i < chars.length; i++) {
            composer.textContent = chars.slice(0, i + 1).join('')
            await sleep(lang === 'en' ? 22 : 55, id)
          }
          await sleep(350, id)
          composer.textContent = ''
          delete composer.dataset.typing
          seat('you')
          add(msgHTML(step))
          await sleep(700, id)
        } else if (step.t === 'sys') {
          add(msgHTML(step))
          await sleep(900, id)
        } else {
          seat(step.who, 'typing')
          const t = add(
            `<div class="msg">${avatar(step.who, lang, true)}<div class="msg__body"><div class="msg__who">${esc(
              name(step.who, lang)
            )}<small>${esc(ROLES[lang][step.who])}</small></div><div class="bubble thinking">${ICON_SPIN}<span>${esc(
              step.thinking
            )}</span></div></div></div>`
          )
          await sleep(1300, id)
          t.remove()
          add(msgHTML(step))
          seat(step.who, 'done')
          await sleep(1500, id)
        }
      }
      replay.hidden = false
      await sleep(6500, id)
      restart(false)
    }

    const renderStatic = () => {
      CHAT[lang].forEach((s) => add(msgHTML(s)))
      $$('.msg, .sys', log).forEach((el) => (el.style.animation = 'none'))
      ;['gemini', 'codex', 'claude'].forEach((s) => seat(s, 'done'))
    }

    const restart = (seedOpening = true) => {
      run++
      log.innerHTML = ''
      composer.textContent = ''
      delete composer.dataset.typing
      replay.hidden = true
      renderSeats()
      if (reduced) {
        return renderStatic()
      }
      let startIndex = 0
      if (seedOpening) {
        CHAT[lang].slice(0, 4).forEach((s) => {
          const node = add(msgHTML(s))
          node.style.animation = 'none'
          if (s.t === 'agent') {
            seat(s.who, 'done')
          }
        })
        startIndex = 4
      }
      play(run, startIndex).catch(() => {})
    }

    replay.addEventListener('click', () => restart(false))
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting && !document.hidden
      if (visible) {
        waiters.splice(0).forEach((f) => f())
      }
    }).observe($('.chat'))
    document.addEventListener('visibilitychange', () => {
      visible = !document.hidden
      if (visible) {
        waiters.splice(0).forEach((f) => f())
      }
    })

    return { restart }
  })()

  // ---------- modes ----------
  let currentMode = 'smart'
  const modeView = $('[data-mode-view]')
  const renderMode = (mode) => {
    currentMode = mode
    const data = MODES[lang][mode]
    $$('[data-mode]').forEach((b) => {
      const on = b.dataset.mode === mode
      b.setAttribute('aria-selected', String(on))
      b.tabIndex = on ? 0 : -1
    })
    modeView.setAttribute('aria-labelledby', `tab-${mode}`)
    modeView.innerHTML = `
      <div class="mv__prompt"><div class="msg msg--you"><div class="msg__body"><div class="bubble">${withMentions(
        data.prompt
      )}</div></div></div></div>
      <p class="mv__note">${ICON_ROUTE}<span>${esc(data.note)}</span></p>
      <ul class="mv__list">${data.rows
        .map(([id, say, why], i) => {
          const silent = say == null
          return `<li class="mv__row"${silent ? ' data-silent' : ''} style="animation-delay:${i * 70}ms">${avatar(
            id,
            lang,
            true
          )}<span class="mv__name">${esc(name(id, lang))}<small>${esc(why || ROLES[lang][id])}</small></span><span class="mv__say">${esc(
            silent ? MODES[lang].silent : say
          )}</span></li>`
        })
        .join('')}</ul>`
  }
  const tabs = $$('[data-mode]')
  tabs.forEach((b, i) => {
    b.addEventListener('click', () => renderMode(b.dataset.mode))
    b.addEventListener('keydown', (e) => {
      const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]
      if (!d) {
        return
      }
      e.preventDefault()
      const n = tabs[(i + d + tabs.length) % tabs.length]
      n.focus()
      renderMode(n.dataset.mode)
    })
  })

  // ---------- gallery ----------
  let currentShot = 'ecommerce'
  const gImg = $('[data-gallery-img]')
  const gCap = $('[data-gallery-cap]')
  const showShot = (id) => {
    currentShot = id
    const [cap, alt] = SHOTS[lang][id]
    $$('[data-shot-tab]').forEach((b) => {
      const on = b.dataset.shotTab === id
      b.setAttribute('aria-selected', String(on))
      b.tabIndex = on ? 0 : -1
    })
    const src = `/assets/shots/${id}-${lang}.webp`
    if (!gImg.src.endsWith(src)) {
      gImg.dataset.loading = ''
      const pre = new Image()
      pre.onload = pre.onerror = () => {
        gImg.src = src
        delete gImg.dataset.loading
      }
      pre.src = src
    }
    gImg.alt = alt
    gCap.textContent = cap
  }
  const shotTabs = $$('[data-shot-tab]')
  shotTabs.forEach((b, i) => {
    b.addEventListener('click', () => showShot(b.dataset.shotTab))
    b.addEventListener('keydown', (e) => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
      if (!d) {
        return
      }
      e.preventDefault()
      const n = shotTabs[(i + d + shotTabs.length) % shotTabs.length]
      n.focus()
      showShot(n.dataset.shotTab)
    })
  })

  // ---------- misc ----------
  const nav = $('.nav')
  const onScroll = () =>
    window.scrollY > 8 ? (nav.dataset.scrolled = '') : delete nav.dataset.scrolled
  window.addEventListener('scroll', onScroll, { passive: true })
  onScroll()

  const shift = $('.shift')
  new IntersectionObserver(
    ([e], o) => {
      if (e.isIntersecting) {
        shift.dataset.seen = ''
        o.disconnect()
      }
    },
    { threshold: 0.5 }
  ).observe(shift)

  $('[data-lang-toggle]').addEventListener('click', () => {
    const next = lang === 'zh' ? 'en' : 'zh'
    localStorage.setItem('coseat-lang', next)
    const url = new URL(location.href)
    url.searchParams.delete('lang')
    history.replaceState(null, '', url)
    applyLang(next)
  })

  capture()
  loadVersion()
  applyLang(pickLang())
})()
