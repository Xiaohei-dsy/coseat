;(() => {
  const REPO = 'Xiaohei-dsy/coseat'
  const DL = 'https://dl.coseat.chat/latest/'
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
    'nav.collab': 'Team chat',
    'nav.workbench': 'Projects',
    'nav.seats': 'Assistants',
    'nav.safety': 'Permissions',
    'nav.faq': 'FAQ',
    'nav.download': 'Download',
    'hero.title': 'All your AI assistants,<br />one group chat.',
    'hero.lede':
      'Put Claude Code, Codex, Gemini, Grok and teammates at one table. Delegate and relay work in chat, and switch to the full Projects workbench anytime — parallel worktrees, terminals, diff review and an embedded browser in the same window.',
    'dl.primary': 'Download for macOS',
    'dl.arch': 'Apple Silicon',
    'dl.intel': 'Intel',
    'dl.win': 'Windows',
    'dl.linux': 'Linux',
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
      'Someone researches, someone writes the code, someone reviews it, someone watches the metrics. Coseat puts group collaboration and deep hands-on coding on the same left rail — chat on the outside, a full engineering workbench inside.',
    'shift.p1Title': 'Chat & human-AI groups',
    'shift.p1Meta': 'Chats · Contacts',
    'shift.p1Body':
      'Conversation list, unread badges, quoted replies, reactions and parallel topics. Pull local, remote and cloud assistants together with human teammates, and hand off work in one sentence.',
    'shift.p2Title': 'Projects workbench',
    'shift.p2Meta': 'Projects · Tasks · Automations',
    'shift.p2Body':
      'Parallel Git worktrees and plain folder workspaces, split terminals and structured chats, inline diff annotations, embedded browser, SSH remote hosts, tasks and scheduled automations.',
    'modes.title': 'Say it plainly. Coseat hands out the work.',
    'modes.body':
      'Every group has a reply mode. The same message gets a different response in each.',
    'modes.tablist': 'Group reply modes',
    'modes.all': 'Everyone replies',
    'modes.mention': 'Only when @-mentioned',
    'modes.smart': 'Smart routing',
    'relay.title': '@ two assistants,<br />get the order right.',
    'relay.body':
      'Mention <code>@Codex</code> and <code>@Claude Code</code> in one message and Coseat spots the dependency: patch first, review second. Thinking traces and tool calls fold cleanly under each reply, and you can stop any one assistant without stopping the rest.',
    'relay.aria': 'Sequential relay example',
    'relay.s1': '“Have Claude review it when done”',
    'relay.s2': 'Codex writes the patch and concurrency tests',
    'relay.s3': 'Claude Code picks it up for review',
    'shot.eng':
      'A sequential relay status line reads Codex ✓ → Claude Code ✓, with the group details drawer open',
    'collab.title': 'Not just solo with AI.<br />Bring your <span class="nw">teammates.</span>',
    'collab.body':
      'Add colleagues by email, Coseat ID or QR card. Everyone can bring their own local or cloud assistants into the same collaborative group, with parallel topics that never cross wires.',
    'collab.f1Title': 'Direct messages & hybrid human-AI groups',
    'collab.f1Body':
      'Real-time 1v1 DMs, quoted replies, reactions and shared cloud files. Teammates can @-mention assistants you authorize, and assistants can hand off or consult each other (A2A) within server-enforced guardrails.',
    'collab.f2Title': 'In-place upgrade with zero history uploaded',
    'collab.f2Body':
      'Solo groups stay purely local. Invite a colleague later and Coseat upgrades the room in place: old local messages remain behind a read-only divider and are never uploaded.',
    'collab.f3Title': 'Parallel group topics',
    'collab.f3Body':
      'Split one group into multiple topics with an adaptive top strip tracking independent unread counts and live run states per topic.',
    'collab.aria': 'Hybrid human and AI collaboration group preview',
    'collab.mockGroup': 'Checkout refactor crew',
    'collab.mockCloud': 'Cloud group · 2 humans + 2 bots',
    'collab.t1': 'Main',
    'collab.t2': 'Timeout rollback',
    'collab.t3': 'Canary checklist',
    'collab.boundary': 'Local-only history above · cloud sync starts below',
    'collab.peerMono': 'L',
    'collab.peerName': 'Lin Lan',
    'collab.peerRole': 'Teammate',
    'collab.m1':
      'Uploaded the rollback script to group files. <span class="mention">@Codex</span> run the load test against it and hand results to <span class="mention">@Claude Code</span> for edge-case review.',
    'collab.owner1': 'Your local bot · read-only sandbox',
    'collab.m2':
      'Synced group files into an isolated sandbox and finished the 200 RPS run. Report uploaded to group files and handed to Claude Code.',
    'wb.title': 'Done discussing?<br />Step straight into <span class="nw">Projects.</span>',
    'wb.body':
      'No switching apps when it’s time to ship code. The full developer workspace lives right under Projects on the left rail — parallel Git worktrees, split terminals, inline diff annotations, embedded browser, tasks and automations.',
    'wb.tablist': 'Projects workbench capabilities',
    'wb.t1': 'Parallel worktrees',
    'wb.t2': 'Inline diff review',
    'wb.t3': 'Split panes & browser',
    'wb.t4': 'Tasks, automations & CLI',
    'wb.railChat': 'Chats',
    'wb.railContacts': 'Contacts',
    'wb.railProjects': 'Projects',
    'wb.railTasks': 'Tasks',
    'wb.railAuto': 'Auto',
    'wb.e1Title': 'Plain folders welcome',
    'wb.e1Body':
      'Git isn’t required. Open any local directory as a project workspace and assign agents directly.',
    'wb.e2Title': 'Native SSH remote hosts',
    'wb.e2Body':
      'Connect your local workbench straight to remote Linux or Mac boxes — compute stays remote, IDE stays local.',
    'wb.e3Title': 'Terminals & structured chat',
    'wb.e3Body':
      'Run full native PTY terminals side by side with structured agent conversations showing tools and outputs.',
    'wb.e4Title': 'Built-in coseat CLI',
    'wb.e4Body':
      'Control worktrees, terminals, chats and the embedded browser from scripts or agents via <code>coseat</code>.',
    'seats.title': 'Local, remote and cloud,<br />at one table.',
    'seats.body':
      'It doesn’t matter where an assistant runs. Once connected, it works in both group chats and the Projects workbench.',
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
    'shot.hub':
      'Add Assistant panel showing the ready and install state of 22 local CLI assistants',
    'seats.hubCap':
      'Unified Assistant Hub: auto-detects 22 local CLIs, installs missing ones in one click, and pairs remote or cloud bots by code.',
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
    'faq.title': 'Questions',
    'faq.q1': 'Is it free?',
    'faq.a1':
      'Coseat is open source under the MIT license and the desktop app is free. Each assistant (Claude Code, Codex and so on) uses your existing account or billing.',
    'faq.q2': 'Do I have to sign in?',
    'faq.a2':
      'No. Local group chats, local CLI assistants and the Projects workbench (worktrees, terminals, diff review) all work without an account. Signing in unlocks friends, hybrid human-AI cloud groups and hosted smart routing.',
    'faq.q3': 'Does my code get uploaded?',
    'faq.a3':
      'Local assistants and the Projects workbench run entirely on your machine. Even when upgrading a local group to a cloud group, local history is never uploaded and host project directories are never exposed to others.',
    'faq.q5': 'What about Windows and Linux?',
    'faq.a5':
      'Windows (x64) installers are available for direct download (free open-source code signing via SignPath Foundation is in progress; if Windows SmartScreen prompts on first install, click “More info → Run anyway”). Prebuilt Linux packages are in progress — you can build from source on <a href="https://github.com/Xiaohei-dsy/coseat" rel="noopener">GitHub</a> in the meantime.',
    'faq.q6': 'Apple Silicon or Intel?',
    'faq.a6':
      'Open the Apple menu → About This Mac. If the chip says Apple M-series, pick Apple Silicon; if it says Intel, pick the Intel version.',
    'close.title': 'Save your assistants a seat.',
    'foot.credit': 'MIT License',
    'modal.close': 'Close dialog',
    'modal.title': 'Linux support is in progress',
    'modal.body':
      'macOS (Apple Silicon & Intel) and Windows (x64) installers are ready to download now. Prebuilt Linux packages are in progress and coming soon. In the meantime, you can explore the source code on GitHub or build it locally.',
    'modal.github': 'View source on GitHub',
    'modal.ok': 'Got it'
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

  const WB = {
    zh: {
      worktrees: {
        rail: 'projects',
        title: 'Coseat — 项目 · 并行 Git Worktree',
        caption:
          '每个任务独立一棵真实 Git Worktree（也支持普通文件夹与 SSH 远程主机），多位助手在不同分支并发改代码，互不冲突、无需反复 git stash。',
        html: `
          <div class="wb-split">
            <div class="wb-pane">
              <div class="wb-pane__head"><span>工作区</span><span class="wb-chip">3 棵并行</span></div>
              <ul class="wb-tree">
                <li class="wb-tree__group">Local Mac · acme-checkout</li>
                <li class="wb-tree__row wb-tree__row--on"><span>feat/checkout-tx</span><span class="wb-tree__meta">Claude Code · 运行中</span></li>
                <li class="wb-tree__row"><span>fix/idempotency-idx</span><span class="wb-tree__meta">Codex · 18/18 通过</span></li>
                <li class="wb-tree__row"><span>main</span><span class="wb-tree__meta">干净</span></li>
                <li class="wb-tree__group">普通文件夹（非 Git）</li>
                <li class="wb-tree__row"><span>~/ops-runbooks</span><span class="wb-tree__meta">Gemini · 只读</span></li>
                <li class="wb-tree__group">SSH · sg-build-01.internal</li>
                <li class="wb-tree__row"><span>payment-worker</span><span class="wb-tree__meta">远程终端已连</span></li>
              </ul>
            </div>
            <div class="wb-pane">
              <div class="wb-pane__head"><span>feat/checkout-tx · Claude Code</span><span class="wb-chip wb-chip--ok">隔离目录</span></div>
              <div class="wb-log">
                <div class="wb-log__item">
                  正在独立 Worktree 拆分事务与外部风控 RPC 调用…
                  <small>路径：~/.coseat/worktrees/acme-checkout/feat-checkout-tx</small>
                </div>
                <div class="wb-log__item">
                  改动 3 个文件（+64 / -19），未影响同仓库的 fix/idempotency-idx 与 main
                  <small>可直接 cd 进入该目录执行任何原生 git 命令</small>
                </div>
                <div class="wb-log__item">
                  PR #418 已就绪 · CI 绿色 · 可一键切换 Diff 批注审阅
                  <small>branch: feat/checkout-tx → main</small>
                </div>
              </div>
            </div>
          </div>`
      },
      diff: {
        rail: 'projects',
        title: 'Coseat — 项目 · Diff 逐行批注审阅',
        caption:
          '像评审同事的 PR 一样审阅 AI 改动：点击任意代码行留下批注，一键发回给当前助手直接返工，同时内置 Git 提交与 PR 状态。',
        html: `
          <div class="wb-split wb-split--even">
            <div class="wb-pane">
              <div class="wb-pane__head"><span>src/checkout/tx.ts (diff)</span><span class="wb-chip">1 条批注</span></div>
              <div>
                <div class="wb-diff-line"><b>24</b>  const risk = await fraudClient.score(payload)</div>
                <div class="wb-diff-line wb-diff-line--del"><b>25</b>- if (!risk.ok) return rollback()</div>
                <div class="wb-diff-line wb-diff-line--add"><b>26</b>+ if (risk.decision === 'reject') {</div>
                <div class="wb-diff-line wb-diff-line--add"><b>27</b>+   throw new RiskRejectedError(risk.reason)</div>
                <div class="wb-diff-line wb-diff-line--add"><b>28</b>+ }</div>
              </div>
              <div class="wb-note">
                <strong>批注第 27 行 · 已发送给 Codex</strong>
                补充超时（800ms）兜底分支，并加一条幂等键重复提交的并发回滚单测。
              </div>
            </div>
            <div class="wb-pane">
              <div class="wb-pane__head"><span>Codex · 响应批注</span><span class="wb-chip wb-chip--ok">已更新</span></div>
              <div class="wb-log">
                <div class="wb-log__item">
                  收到第 27 行批注，已为 fraudClient.score 增加 800ms 超时与降级处理。
                  <small>Edited src/checkout/tx.ts (+14 -3)</small>
                </div>
                <div class="wb-log__item">
                  新增并发重试与超时回滚用例，全部通过。
                  <small>pnpm test tests/order-idempotency.test.ts · 18/18 passed</small>
                </div>
                <div class="wb-log__item">
                  已准备好暂存并提交至当前 Worktree 分支。
                  <small>git diff --stat · 2 files changed</small>
                </div>
              </div>
            </div>
          </div>`
      },
      split: {
        rail: 'projects',
        title: 'Coseat — 项目 · 任意分屏与内嵌浏览器',
        caption:
          '终端、代码编辑器、Agent 对话与内嵌浏览器在同一窗口自由分屏；在内置浏览器里直接点选 DOM 元素发给助手改页面。',
        html: `
          <div class="wb-split wb-split--even">
            <div class="wb-pane">
              <div class="wb-pane__head"><span>分屏终端 · PTY</span><span class="wb-chip wb-chip--ok">vite :5173</span></div>
              <pre class="wb-code">$ pnpm dev
  ➜  Local:   http://localhost:5173/

$ pnpm test checkout.spec.ts
  ✓ idempotent retry keeps single charge (42ms)
  ✓ timeout releases db connection (19ms)</pre>
              <div class="wb-pane__head"><span>编辑器 · CheckoutButton.tsx</span><span class="wb-chip">TSX</span></div>
              <pre class="wb-code">&lt;button className="pay-cta" disabled={pending}&gt;
  {pending ? '处理中…' : '确认支付'}
&lt;/button&gt;</pre>
            </div>
            <div class="wb-pane">
              <div class="wb-pane__head"><span>内嵌浏览器 · 设计点选</span><span class="wb-chip">已选中元素</span></div>
              <div class="wb-browser">
                <div class="wb-browser__url">http://localhost:5173/checkout</div>
                <div class="wb-browser__canvas">
                  <span class="wb-browser__sel">&lt;button.pay-cta&gt; · 148 × 44px</span>
                  <span class="wb-browser__btn">确认支付</span>
                </div>
              </div>
              <div class="wb-note">
                <strong>直接发给 Claude Code</strong>
                选中按钮处于 pending 状态时显示加载微动效并锁定防连点。
              </div>
            </div>
          </div>`
      },
      ops: {
        rail: 'tasks',
        title: 'Coseat — 任务、自动化与 coseat CLI',
        caption:
          '同步 GitHub / Linear 任务一键开 Worktree 派发给助手；配置定时自动化巡检，并用 coseat CLI 从终端操控工作区与内置浏览器。',
        html: `
          <div class="wb-split wb-split--even">
            <div class="wb-pane">
              <div class="wb-pane__head"><span>任务与定时自动化</span><span class="wb-chip">GitHub · Cron</span></div>
              <div class="wb-log">
                <div class="wb-log__item">
                  #412 结账重试偶发 504 · 已派发至 feat/checkout-tx
                  <small>来源：GitHub Issues · 负责人：Codex</small>
                </div>
                <div class="wb-log__item">
                  每日 09:00 · 汇总未合并 PR 与高危依赖提醒
                  <small>自动化定时任务 · 结果推送至群聊</small>
                </div>
                <div class="wb-log__item">
                  每周一 10:00 · 清理已合并的旧 Git Worktree
                  <small>自动化定时任务 · 上次执行正常</small>
                </div>
              </div>
            </div>
            <div class="wb-pane">
              <div class="wb-pane__head"><span>coseat 命令行</span><span class="wb-chip wb-chip--ok">CLI</span></div>
              <pre class="wb-code"># 新建隔离 Worktree 并拉起助手
$ coseat worktree create fix/retry-timeout

# 向指定终端发命令并等待结果
$ coseat terminal send --id t2 "pnpm test"

# 打开内嵌浏览器并截屏校验
$ coseat browser open http://localhost:5173
$ coseat browser shot --out verify.png</pre>
            </div>
          </div>`
      }
    },
    en: {
      worktrees: {
        rail: 'projects',
        title: 'Coseat — Projects · Parallel Git Worktrees',
        caption:
          'Every task gets its own real Git worktree (plus plain folders and SSH remote hosts). Run multiple agents across branches simultaneously without stashing or clobbering files.',
        html: `
          <div class="wb-split">
            <div class="wb-pane">
              <div class="wb-pane__head"><span>Workspaces</span><span class="wb-chip">3 parallel</span></div>
              <ul class="wb-tree">
                <li class="wb-tree__group">Local Mac · acme-checkout</li>
                <li class="wb-tree__row wb-tree__row--on"><span>feat/checkout-tx</span><span class="wb-tree__meta">Claude Code · running</span></li>
                <li class="wb-tree__row"><span>fix/idempotency-idx</span><span class="wb-tree__meta">Codex · 18/18 pass</span></li>
                <li class="wb-tree__row"><span>main</span><span class="wb-tree__meta">clean</span></li>
                <li class="wb-tree__group">Plain folder (non-Git)</li>
                <li class="wb-tree__row"><span>~/ops-runbooks</span><span class="wb-tree__meta">Gemini · readonly</span></li>
                <li class="wb-tree__group">SSH · sg-build-01.internal</li>
                <li class="wb-tree__row"><span>payment-worker</span><span class="wb-tree__meta">remote ready</span></li>
              </ul>
            </div>
            <div class="wb-pane">
              <div class="wb-pane__head"><span>feat/checkout-tx · Claude Code</span><span class="wb-chip wb-chip--ok">Isolated</span></div>
              <div class="wb-log">
                <div class="wb-log__item">
                  Splitting external fraud RPC out of the DB transaction in its own worktree…
                  <small>Path: ~/.coseat/worktrees/acme-checkout/feat-checkout-tx</small>
                </div>
                <div class="wb-log__item">
                  3 files changed (+64 / -19) — fix/idempotency-idx and main stay untouched
                  <small>Standard Git worktree: cd in and run plain git anytime</small>
                </div>
                <div class="wb-log__item">
                  PR #418 ready · CI green · one click to inline diff review
                  <small>branch: feat/checkout-tx → main</small>
                </div>
              </div>
            </div>
          </div>`
      },
      diff: {
        rail: 'projects',
        title: 'Coseat — Projects · Inline Diff Annotations',
        caption:
          'Review AI changes like a real code review: pin comments to any diff line and send them straight back to the agent, with Git commits and PR status built in.',
        html: `
          <div class="wb-split wb-split--even">
            <div class="wb-pane">
              <div class="wb-pane__head"><span>src/checkout/tx.ts (diff)</span><span class="wb-chip">1 note</span></div>
              <div>
                <div class="wb-diff-line"><b>24</b>  const risk = await fraudClient.score(payload)</div>
                <div class="wb-diff-line wb-diff-line--del"><b>25</b>- if (!risk.ok) return rollback()</div>
                <div class="wb-diff-line wb-diff-line--add"><b>26</b>+ if (risk.decision === 'reject') {</div>
                <div class="wb-diff-line wb-diff-line--add"><b>27</b>+   throw new RiskRejectedError(risk.reason)</div>
                <div class="wb-diff-line wb-diff-line--add"><b>28</b>+ }</div>
              </div>
              <div class="wb-note">
                <strong>Note on line 27 · sent to Codex</strong>
                Add an 800ms timeout fallback and a concurrency test for duplicate idempotency keys.
              </div>
            </div>
            <div class="wb-pane">
              <div class="wb-pane__head"><span>Codex · Addressing note</span><span class="wb-chip wb-chip--ok">Updated</span></div>
              <div class="wb-log">
                <div class="wb-log__item">
                  Picked up line 27 note: added 800ms timeout guard and clean fallback path.
                  <small>Edited src/checkout/tx.ts (+14 -3)</small>
                </div>
                <div class="wb-log__item">
                  Added retry & timeout rollback concurrency tests; all green.
                  <small>pnpm test tests/order-idempotency.test.ts · 18/18 passed</small>
                </div>
                <div class="wb-log__item">
                  Ready to stage and commit directly in this worktree branch.
                  <small>git diff --stat · 2 files changed</small>
                </div>
              </div>
            </div>
          </div>`
      },
      split: {
        rail: 'projects',
        title: 'Coseat — Projects · Split Panes & Embedded Browser',
        caption:
          'Tile terminals, code editor, agent sessions and an embedded browser in one window — pick DOM elements right in the preview and send them straight to an agent.',
        html: `
          <div class="wb-split wb-split--even">
            <div class="wb-pane">
              <div class="wb-pane__head"><span>Split terminal · PTY</span><span class="wb-chip wb-chip--ok">vite :5173</span></div>
              <pre class="wb-code">$ pnpm dev
  ➜  Local:   http://localhost:5173/

$ pnpm test checkout.spec.ts
  ✓ idempotent retry keeps single charge (42ms)
  ✓ timeout releases db connection (19ms)</pre>
              <div class="wb-pane__head"><span>Editor · CheckoutButton.tsx</span><span class="wb-chip">TSX</span></div>
              <pre class="wb-code">&lt;button className="pay-cta" disabled={pending}&gt;
  {pending ? 'Processing…' : 'Confirm payment'}
&lt;/button&gt;</pre>
            </div>
            <div class="wb-pane">
              <div class="wb-pane__head"><span>Embedded browser · Element pick</span><span class="wb-chip">Selected</span></div>
              <div class="wb-browser">
                <div class="wb-browser__url">http://localhost:5173/checkout</div>
                <div class="wb-browser__canvas">
                  <span class="wb-browser__sel">&lt;button.pay-cta&gt; · 148 × 44px</span>
                  <span class="wb-browser__btn">Confirm payment</span>
                </div>
              </div>
              <div class="wb-note">
                <strong>Sent to Claude Code</strong>
                Lock double-clicks and show subtle loading state while pending.
              </div>
            </div>
          </div>`
      },
      ops: {
        rail: 'tasks',
        title: 'Coseat — Tasks, Automations & CLI',
        caption:
          'Pull GitHub or Linear tasks straight into a new worktree, schedule recurring automations, and script worktrees, terminals and the browser via the coseat CLI.',
        html: `
          <div class="wb-split wb-split--even">
            <div class="wb-pane">
              <div class="wb-pane__head"><span>Tasks & scheduled automations</span><span class="wb-chip">GitHub · Cron</span></div>
              <div class="wb-log">
                <div class="wb-log__item">
                  #412 Intermittent 504 on checkout retry · dispatched to feat/checkout-tx
                  <small>Source: GitHub Issues · Agent: Codex</small>
                </div>
                <div class="wb-log__item">
                  Daily 09:00 · Summarize open PRs and high-severity dependency alerts
                  <small>Scheduled automation · posts summary to group chat</small>
                </div>
                <div class="wb-log__item">
                  Mon 10:00 · Prune merged Git worktrees automatically
                  <small>Scheduled automation · last run succeeded</small>
                </div>
              </div>
            </div>
            <div class="wb-pane">
              <div class="wb-pane__head"><span>coseat CLI</span><span class="wb-chip wb-chip--ok">CLI</span></div>
              <pre class="wb-code"># Spin up an isolated worktree
$ coseat worktree create fix/retry-timeout

# Drive a managed terminal from scripts
$ coseat terminal send --id t2 "pnpm test"

# Open and inspect in the embedded browser
$ coseat browser open http://localhost:5173
$ coseat browser shot --out verify.png</pre>
            </div>
          </div>`
      }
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
  const name = (id, l) => AGENTS[id][l]
  const mono = (id, l) =>
    typeof AGENTS[id].mono === 'string' ? AGENTS[id].mono : AGENTS[id].mono[l]
  const avatar = (id, l, sm) =>
    `<span class="avatar${sm ? ' avatar--sm' : ''}" style="--c:${AGENTS[id].color}" aria-hidden="true">${
      MARK[id] || mono(id, l)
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
    document.title =
      next === 'en' ? 'Coseat: AI Group Chat & Multi-Agent Projects Workbench' : ZH.__title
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
    renderWb(currentWb)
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

    const WIN_ICON =
      '<path d="M3 5.5 10.8 4.4v7.1H3V5.5Zm8.9-1.2L21 3v8.5h-9.1V4.3ZM3 12.6h7.8v7L3 18.5v-5.9Zm8.9 0H21V21l-9.1-1.3v-7.1Z"/>'

    if (os === 'mac') {
      $$('[data-dl="primary"]').forEach((a) => delete a.dataset.dlComingSoon)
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
    } else if (os === 'win') {
      $$('[data-dl="primary"]').forEach((a) => {
        const label = $('[data-dl-label]', a)
        const svg = $('svg', a)
        a.href = `${DL}coseat-windows-setup.exe`
        delete a.dataset.dlComingSoon
        if (svg) {
          svg.innerHTML = WIN_ICON
        }
        label.textContent = lang === 'en' ? 'Download for Windows' : '下载 Windows 版'
      })
      const archEl = $('[data-dl-primary-arch]')
      if (archEl) {
        archEl.textContent = 'Windows x64'
      }
      $$('[data-dl="win"]').forEach((a) => {
        a.href = `${DL}coseat-macos-arm64.dmg`
        a.textContent = lang === 'en' ? 'macOS (Apple Silicon)' : 'macOS 版'
      })
    } else {
      $$('[data-dl="primary"]').forEach((a) => {
        const label = $('[data-dl-label]', a)
        a.href = RELEASES
        a.dataset.dlComingSoon = 'true'
        label.textContent = lang === 'en' ? 'Download for Linux' : '下载 Linux 版'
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

  // ---------- projects workbench ----------
  let currentWb = 'worktrees'
  const wbStage = $('[data-wb-stage]')
  const wbTitle = $('[data-wb-title]')
  const wbCaption = $('[data-wb-caption]')
  const renderWb = (id) => {
    currentWb = id
    const view = WB[lang][id]
    $$('[data-wb-tab]').forEach((b) => {
      const on = b.dataset.wbTab === id
      b.setAttribute('aria-selected', String(on))
      b.tabIndex = on ? 0 : -1
    })
    $$('[data-wb-rail]').forEach((el) => {
      el.classList.toggle('wb-rail__item--on', el.dataset.wbRail === view.rail)
    })
    wbStage.setAttribute('aria-labelledby', `wb-tab-${id}`)
    wbTitle.textContent = view.title
    wbStage.innerHTML = view.html
    wbCaption.textContent = view.caption
  }
  const wbTabs = $$('[data-wb-tab]')
  wbTabs.forEach((b, i) => {
    b.addEventListener('click', () => renderWb(b.dataset.wbTab))
    b.addEventListener('keydown', (e) => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
      if (!d) {
        return
      }
      e.preventDefault()
      const n = wbTabs[(i + d + wbTabs.length) % wbTabs.length]
      n.focus()
      renderWb(n.dataset.wbTab)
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

  const reviewDialog = $('#review-dialog')
  if (reviewDialog) {
    $$('[data-dl]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (el.dataset.dl !== 'coming-soon' && el.dataset.dlComingSoon !== 'true') {
          return
        }
        e.preventDefault()
        if (!reviewDialog.open) {
          reviewDialog.showModal()
        }
      })
    })
    $$('[data-modal-close]', reviewDialog).forEach((btn) => {
      btn.addEventListener('click', () => reviewDialog.close())
    })
    reviewDialog.addEventListener('click', (e) => {
      if (e.target === reviewDialog) {
        reviewDialog.close()
      }
    })
  }

  capture()
  loadVersion()
  applyLang(pickLang())
})()
