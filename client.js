/**
 * Jira panel — the browser half.
 *
 * One tab type for the session's right Sidebar. The guide's entry opens it; the
 * body lists issues through the host's Jira RPC route, opens one issue for its
 * details and comments, and comments or transitions it from there. The host
 * owns every Jira call and every stored credential; this half only renders what
 * the host answered and sends the two user-confirmed writes.
 */
window.__ModuleLoader__.load({
  id: 'dsh-my-jira',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /** This bundle's package name, which identifies the module and the tab type. */
    const PACKAGE_NAME = 'dsh-my-jira'
    /** This bundle's locale namespace. */
    const NS = 'jiraPanel'
    /** Tab kind this bundle opens; namespaced so it can never claim another type's. */
    const TAB_KIND = `${PACKAGE_NAME}/jira`
    /** Host route the panel posts to, registered by this package's host half. */
    const RPC_PATH = '/api/dsh-my-jira/rpc'
    /** Host route that streams inline images and attachment downloads. */
    const ATTACHMENT_PATH = '/api/dsh-my-jira/attachment'
    /** Name of the bundled analysis skill the analysis prompt tells the agent to load. */
    const ANALYSIS_SKILL = 'jira-issue-analysis'
    /** Site the connection form starts from; empty so no customer instance is baked in. */
    const DEFAULT_SITE = ''
    /** Longest comment Jira Server accepts for one comment. */
    const MAX_COMMENT_CHARS = 32_767
    /** The filter bar's state before the user narrows anything. */
    const DEFAULT_FILTERS = {
      projects: [], issueTypes: [], statuses: [], priorities: [], assignee: 'currentUser', text: '',
    }
    /** Failure codes whose panel copy replaces the host's technical message. */
    const LOCALIZED_ERROR_CODES = new Set([
      'host-unreachable', 'not-connected', 'invalid-credentials', 'unauthorized', 'forbidden',
      'timeout', 'network', 'credentials-failed', 'too-large',
    ])

    /** Every visible string, in the user's language and English. */
    const DICTIONARIES = {
      zh: {
        'title': 'Jira 面板',
        'chipTitle': 'Jira',
        'loading': '正在连接 Jira…',
        'retry': '重试',
        'guide.description': '查看指派给你的 issue，点开评论或流转状态。',
        'setup.title': '连接 Jira',
        'setup.hint': '填写 Jira 地址与个人访问令牌（PAT）。令牌保存在本机 DSH 凭据存储中，只会发送给你填写的 Jira 站点。',
        'setup.site': 'Jira 地址',
        'setup.sitePlaceholder': 'https://jira.example.com',
        'setup.pat': '个人访问令牌（PAT）',
        'setup.patPlaceholder': '粘贴 PAT',
        'setup.connect': '保存并连接',
        'setup.connecting': '正在连接…',
        'setup.cancel': '取消',
        'setup.errorSite': '请填写 Jira 地址。',
        'setup.errorPat': '请填写 PAT。',
        'settings': '连接设置',
        'refresh': '刷新',
        'back': '返回列表',
        'filter.label': 'JQL 或现有筛选器',
        'filter.placeholder': '默认指派给我；可粘贴 JQL、筛选器 ID 或筛选器链接',
        'filter.query': '查询',
        'filter.saved': '筛选器：{name}',
        'filters.project': '项目',
        'filters.issueType': '类型',
        'filters.status': '状态',
        'filters.priority': '优先级',
        'filters.assignee': '经办人',
        'filters.text': '包含文本',
        'filters.textPlaceholder': '摘要、描述或评论',
        'filters.all': '全部',
        'filters.currentUser': '当前用户',
        'filters.customUser': '指定用户',
        'filters.userPlaceholder': 'Jira 用户名',
        'filters.search': '搜索',
        'filters.reset': '重置',
        'filters.advanced': '高级 JQL',
        'filters.basic': '简单过滤',
        'filters.done': '完成',
        'filters.loadingOptions': '正在读取筛选选项…',
        'filters.optionsFailed': '筛选选项读取失败，仍可直接搜索。',
        'list.loading': '正在读取问题…',
        'list.empty': '没有匹配的问题。',
        'list.more': '加载更多',
        'list.loadingMore': '正在加载…',
        'list.progress': '已显示 {loaded} / {total}',
        'list.untitled': '（无标题）',
        'list.unknownStatus': '未知状态',
        'list.noPriority': '无优先级',
        'detail.loading': '正在读取详情…',
        'detail.description': '描述',
        'detail.descriptionEmpty': '没有描述。',
        'detail.attachments': '附件（{count}）',
        'analyze.button': '分析',
        'analyze.current': '在当前会话分析',
        'analyze.new': '新建分析会话',
        'analyze.copy': '复制提示词',
        'analyze.sent': '已发送到当前会话。',
        'analyze.draft': '已新建会话并填入分析提示词，回车即可开始。',
        'analyze.copied': '提示词已复制。',
        'analyze.failed': '无法发起分析，请稍后重试。',
        'openInJira': '在 Jira 中打开',
        'detail.comments': '评论（{count}）',
        'detail.commentsTitle': '评论',
        'detail.commentsEmpty': '还没有评论。',
        'detail.commentsOmitted': '仅显示最近 {shown} 条，共 {total} 条。',
        'detail.commentsUnavailable': '无法读取评论。',
        'field.status': '状态',
        'field.priority': '优先级',
        'field.assignee': '经办人',
        'field.reporter': '报告人',
        'field.type': '类型',
        'field.updated': '更新时间',
        'field.none': '无',
        'comment.placeholder': '写下评论…',
        'comment.send': '发表评论',
        'comment.sending': '正在发表…',
        'transition.label': '流转状态',
        'transition.placeholder': '选择目标状态',
        'transition.submit': '执行流转',
        'transition.submitting': '正在流转…',
        'transition.empty': '当前没有可用的流转。',
        'transition.unavailable': '无法读取可用流转。',
        'notice.commentAdded': '评论已发表。',
        'notice.transitioned': '状态已更新。',
        'error.title': '操作失败',
        'error.unknown': '操作失败。',
        'error.host-unreachable': '本地宿主没有响应，请重试。',
        'error.not-connected': '尚未连接 Jira。',
        'error.invalid-credentials': '已保存的 PAT 不再被接受，请重新填写。',
        'error.unauthorized': 'PAT 无效或已过期，请重新填写。',
        'error.forbidden': '当前账号没有执行该操作的权限。',
        'error.timeout': '请求 Jira 超时，请重试。',
        'error.network': '无法连接 Jira，请检查地址与网络。',
        'error.credentials-failed': '无法写入 DSH 凭据存储。',
        'error.too-large': '请求内容过大。',
      },
      en: {
        'title': 'Jira panel',
        'chipTitle': 'Jira',
        'loading': 'Connecting to Jira…',
        'retry': 'Retry',
        'guide.description': 'See your assigned issues; open one to comment or transition it.',
        'setup.title': 'Connect Jira',
        'setup.hint': 'Enter the Jira site and a personal access token (PAT). The token is stored in the DSH credential store on this machine and is sent only to the Jira site you enter.',
        'setup.site': 'Jira site',
        'setup.sitePlaceholder': 'https://jira.example.com',
        'setup.pat': 'Personal access token (PAT)',
        'setup.patPlaceholder': 'Paste the PAT',
        'setup.connect': 'Save and connect',
        'setup.connecting': 'Connecting…',
        'setup.cancel': 'Cancel',
        'setup.errorSite': 'Enter the Jira site address.',
        'setup.errorPat': 'Enter the personal access token.',
        'settings': 'Connection settings',
        'refresh': 'Refresh',
        'back': 'Back to the list',
        'filter.label': 'JQL or an existing filter',
        'filter.placeholder': 'Defaults to your issues; paste a JQL, a filter id, or a filter link',
        'filter.query': 'Query',
        'filter.saved': 'Filter: {name}',
        'filters.project': 'Project',
        'filters.issueType': 'Type',
        'filters.status': 'Status',
        'filters.priority': 'Priority',
        'filters.assignee': 'Assignee',
        'filters.text': 'Contains text',
        'filters.textPlaceholder': 'Summary, description, or comments',
        'filters.all': 'All',
        'filters.currentUser': 'Current user',
        'filters.customUser': 'Someone',
        'filters.userPlaceholder': 'Jira username',
        'filters.search': 'Search',
        'filters.reset': 'Reset',
        'filters.advanced': 'Advanced JQL',
        'filters.basic': 'Simple filters',
        'filters.done': 'Done',
        'filters.loadingOptions': 'Loading filter options…',
        'filters.optionsFailed': 'Filter options failed to load; you can still search.',
        'list.loading': 'Reading issues…',
        'list.empty': 'No issues match.',
        'list.more': 'Load more',
        'list.loadingMore': 'Loading…',
        'list.progress': 'Showing {loaded} of {total}',
        'list.untitled': '(untitled)',
        'list.unknownStatus': 'Unknown status',
        'list.noPriority': 'No priority',
        'detail.loading': 'Reading the issue…',
        'detail.description': 'Description',
        'detail.descriptionEmpty': 'No description.',
        'detail.attachments': 'Attachments ({count})',
        'analyze.button': 'Analyze',
        'analyze.current': 'Analyze in this session',
        'analyze.new': 'New analysis session',
        'analyze.copy': 'Copy prompt',
        'analyze.sent': 'Sent to this session.',
        'analyze.draft': 'Opened a new session with the analysis prompt; press Enter to start.',
        'analyze.copied': 'Prompt copied.',
        'analyze.failed': 'Could not start the analysis. Try again.',
        'openInJira': 'Open in Jira',
        'detail.comments': 'Comments ({count})',
        'detail.commentsTitle': 'Comments',
        'detail.commentsEmpty': 'No comments yet.',
        'detail.commentsOmitted': 'Showing the latest {shown} of {total}.',
        'detail.commentsUnavailable': 'The comments could not be read.',
        'field.status': 'Status',
        'field.priority': 'Priority',
        'field.assignee': 'Assignee',
        'field.reporter': 'Reporter',
        'field.type': 'Type',
        'field.updated': 'Updated',
        'field.none': 'None',
        'comment.placeholder': 'Write a comment…',
        'comment.send': 'Comment',
        'comment.sending': 'Posting…',
        'transition.label': 'Transition',
        'transition.placeholder': 'Choose a target status',
        'transition.submit': 'Transition',
        'transition.submitting': 'Transitioning…',
        'transition.empty': 'No transition is available.',
        'transition.unavailable': 'The available transitions could not be read.',
        'notice.commentAdded': 'Comment posted.',
        'notice.transitioned': 'Status updated.',
        'error.title': 'Something went wrong',
        'error.unknown': 'Something went wrong.',
        'error.host-unreachable': 'The local host did not answer. Try again.',
        'error.not-connected': 'Jira is not connected yet.',
        'error.invalid-credentials': 'The stored PAT is no longer accepted. Enter it again.',
        'error.unauthorized': 'The PAT is invalid or expired. Enter it again.',
        'error.forbidden': 'This account is not allowed to do that.',
        'error.timeout': 'Jira did not answer in time. Try again.',
        'error.network': 'Jira could not be reached. Check the site address and network.',
        'error.credentials-failed': 'The DSH credential store refused the write.',
        'error.too-large': 'The request is too large.',
      },
    }

    /**
     * Fill `{name}` placeholders for the dictionary fallback used before the
     * locale service is available.
     * @param {string} template dictionary text.
     * @param {Record<string, unknown> | undefined} params values.
     * @returns {string} filled text.
     */
    function fill(template, params) {
      if (params === undefined) return template
      return template.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match))
    }

    /**
     * Build a translate function from the slot's `t`, falling back to the
     * plugin's own Chinese dictionary.
     * @param {Function | undefined} t the slot's translate function.
     * @returns {(key: string, params?: Record<string, unknown>) => string} translate.
     */
    function translateOf(t) {
      if (typeof t !== 'function') return (key, params) => fill(DICTIONARIES.zh[key] ?? key, params)
      return (key, params) => {
        try {
          const value = t(key, params)
          return typeof value === 'string' && value !== '' ? value : fill(DICTIONARIES.zh[key] ?? key, params)
        } catch {
          return fill(DICTIONARIES.zh[key] ?? key, params)
        }
      }
    }

    /**
     * Subscribe to the Client locale preference.
     * @param {object} ctx client plugin context.
     * @returns {string} the active locale id.
     */
    function useLocaleId(ctx) {
      const [, force] = React.useReducer(revision => revision + 1, 0)
      React.useEffect(() => {
        if (typeof ctx.locale?.subscribe !== 'function') return undefined
        return ctx.locale.subscribe(() => force())
      }, [])
      try {
        return ctx.locale?.getLocale?.().active ?? 'en'
      } catch {
        return 'en'
      }
    }

    /**
     * Post one request to this package's host half.
     * @param {string} op operation name.
     * @param {Record<string, unknown> | undefined} args operation arguments.
     * @param {AbortSignal | undefined} signal tab lifetime.
     * @returns {Promise<any>} the host's value.
     */
    async function callHost(op, args, signal) {
      let response
      try {
        response = await fetch(RPC_PATH, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(args === undefined ? { op } : { op, ...args }),
          credentials: 'same-origin',
          cache: 'no-store',
          signal,
        })
      } catch (error) {
        if (error !== null && typeof error === 'object' && error.name === 'AbortError') throw error
        const failure = new Error('The local host did not answer.')
        failure.code = 'host-unreachable'
        throw failure
      }
      let payload = null
      try {
        payload = await response.json()
      } catch {
        payload = null
      }
      if (payload === null || typeof payload !== 'object') {
        const failure = new Error(`The local host answered HTTP ${response.status} without data.`)
        failure.code = response.status === 401 || response.status === 403 ? 'forbidden' : 'host-unreachable'
        throw failure
      }
      if (payload.ok !== true) {
        const failure = new Error(typeof payload.error?.message === 'string' ? payload.error.message : 'The request failed.')
        failure.code = typeof payload.error?.code === 'string' ? payload.error.code : 'jira-failed'
        failure.details = payload.error?.details
        throw failure
      }
      return payload.value
    }

    /**
     * Whether a thrown value is this panel's own cancellation.
     * @param {any} error thrown value.
     * @returns {boolean} true for an aborted or cancelled request.
     */
    function isAbort(error) {
      return error !== null && typeof error === 'object' && (error.name === 'AbortError' || error.code === 'cancelled')
    }

    /**
     * Readable text for a failure, localizing the codes the panel owns.
     * @param {any} error thrown value.
     * @param {Function} t translate function.
     * @returns {string} readable text.
     */
    function describeError(error, t) {
      const code = typeof error?.code === 'string' ? error.code : ''
      if (LOCALIZED_ERROR_CODES.has(code)) {
        const localized = t(`error.${code}`)
        if (typeof localized === 'string' && localized !== `error.${code}`) return localized
      }
      if (typeof error?.message === 'string' && error.message !== '') return error.message
      return t('error.unknown')
    }

    /**
     * The BCP 47 tag used for dates, preferring the locale service's language.
     * @param {string} localeId active locale id.
     * @returns {string} a language tag.
     */
    function localeTag(localeId) {
      return String(localeId ?? 'en').toLowerCase().startsWith('zh') ? 'zh-CN' : 'en'
    }

    /**
     * Format one instant as a local date and time.
     * @param {string} iso ISO instant.
     * @param {string} localeId active locale id.
     * @returns {string} readable date and time, or an empty string.
     */
    function formatDateTime(iso, localeId) {
      if (typeof iso !== 'string' || iso === '') return ''
      const millis = Date.parse(iso)
      if (!Number.isFinite(millis)) return iso
      try {
        return new Intl.DateTimeFormat(localeTag(localeId), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(millis))
      } catch {
        return new Date(millis).toLocaleString()
      }
    }

    /**
     * Format one instant relative to now, falling back to an absolute date far
     * in the past.
     * @param {string} iso ISO instant.
     * @param {string} localeId active locale id.
     * @returns {string} readable relative time, or an empty string.
     */
    function formatRelative(iso, localeId) {
      if (typeof iso !== 'string' || iso === '') return ''
      const millis = Date.parse(iso)
      if (!Number.isFinite(millis)) return iso
      const diff = millis - Date.now()
      const absolute = Math.abs(diff)
      try {
        const formatter = new Intl.RelativeTimeFormat(localeTag(localeId), { numeric: 'auto' })
        if (absolute < 60_000) return formatter.format(Math.round(diff / 1000), 'second')
        if (absolute < 3_600_000) return formatter.format(Math.round(diff / 60_000), 'minute')
        if (absolute < 86_400_000) return formatter.format(Math.round(diff / 3_600_000), 'hour')
        if (absolute < 2_592_000_000) return formatter.format(Math.round(diff / 86_400_000), 'day')
      } catch {
        // Older engines without RelativeTimeFormat read the absolute date below.
      }
      return formatDateTime(iso, localeId)
    }

    /**
     * The issue glyph: a ticket with a status line and two text lines, drawn on
     * `currentColor` so each seat supplies its own ink.
     * @param {{size?: number, className?: string}} props rendered size and class.
     * @returns {React.ReactElement} the glyph.
     */
    function JiraGlyph({ size = 16, className }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 36 36', fill: 'none', className, 'aria-hidden': true,
      },
      h('rect', { x: 7, y: 5, width: 22, height: 26, rx: 5, stroke: 'currentColor', strokeWidth: 2.4 }),
      h('rect', { x: 11, y: 10.5, width: 8, height: 2.4, rx: 1.2, fill: 'currentColor' }),
      h('rect', { x: 11, y: 16, width: 14, height: 2.4, rx: 1.2, fill: 'currentColor', opacity: 0.55 }),
      h('rect', { x: 11, y: 21.5, width: 11, height: 2.4, rx: 1.2, fill: 'currentColor', opacity: 0.55 }),
      h('circle', { cx: 25.5, cy: 26.5, r: 2.2, fill: 'currentColor' }),
      )
    }

    /**
     * One labelled field of the detail grid.
     * @param {{label: string, children: React.ReactNode}} props field content.
     * @returns {React.ReactElement} the field.
     */
    function Field({ label, children }) {
      return h('div', { className: 'jira-field' },
        h('span', { className: 'jira-field-label' }, label),
        h('span', { className: 'jira-field-value' }, children),
      )
    }

    /**
     * A status pill using Jira's own status category for its marker colour.
     * @param {{status: {name: string, category: string}, fallback: string}} props the status.
     * @returns {React.ReactElement} the pill.
     */
    function StatusChip({ status, fallback }) {
      const name = typeof status?.name === 'string' && status.name !== '' ? status.name : fallback
      const category = typeof status?.category === 'string' ? status.category : ''
      return h('span', { className: 'jira-chip', title: name },
        h('span', { className: 'jira-dot', 'data-category': category }),
        h('span', { className: 'jira-chip-text' }, name),
      )
    }

    /**
     * A compact failure notice with an optional retry.
     * @param {{error: any, t: Function, onRetry?: Function}} props the failure.
     * @returns {React.ReactElement} the notice.
     */
    function Failure({ error, t, onRetry }) {
      return h('div', { className: 'jira-notice jira-notice-error', role: 'alert' },
        h('div', { className: 'jira-notice-title' }, t('error.title')),
        h('div', { className: 'jira-notice-text' }, describeError(error, t)),
        typeof onRetry === 'function'
          ? h('div', { className: 'jira-actions' }, h('button', { type: 'button', className: 'jira-button', onClick: onRetry }, t('retry')))
          : null,
      )
    }

    /**
     * The shared small spinner and its line.
     * @param {{label: string}} props the line beside the spinner.
     * @returns {React.ReactElement} the loading row.
     */
    function Loading({ label }) {
      return h('div', { className: 'jira-loading', role: 'status' },
        h('span', { className: 'jira-spinner', 'aria-hidden': true }),
        h('span', null, label),
      )
    }

    /**
     * A labelled multi-select popover used by one filter of the filter bar.
     * @param {{label: string, options: string[], selected: string[], allLabel: string, doneLabel: string, onChange: (next: string[]) => void}} props control data.
     * @returns {React.ReactElement} the popover control.
     */
    function MultiSelect({ label, options, selected, allLabel, doneLabel, onChange }) {
      const [open, setOpen] = React.useState(false)
      const summary = selected.length === 0
        ? allLabel
        : (selected.length === 1 ? selected[0] : `${selected[0]} +${selected.length - 1}`)
      return h('div', { className: 'jira-field jira-ms' },
        h('span', { className: 'jira-field-label' }, label),
        h('button', {
          type: 'button', className: 'jira-control jira-ms-button', 'aria-expanded': open,
          title: selected.join(', '),
          onClick: () => setOpen(value => !value),
        },
          h('span', { className: 'jira-control-value' }, summary),
          h('span', { className: 'jira-control-caret', 'aria-hidden': true }, '▾'),
        ),
        open
          ? h('div', { className: 'jira-ms-pop', role: 'group', 'aria-label': label },
            h('div', { className: 'jira-ms-options' },
              options.length === 0
                ? h('span', { className: 'jira-hint' }, allLabel)
                : options.map(option => h('label', { key: option, className: 'jira-ms-option' },
                  h('input', {
                    type: 'checkbox', checked: selected.includes(option),
                    onChange: event => onChange(event.target.checked
                      ? selected.concat(option)
                      : selected.filter(item => item !== option)),
                  }),
                  option,
                )),
            ),
            h('div', { className: 'jira-ms-actions' },
              h('button', { type: 'button', className: 'jira-button jira-button-small', onClick: () => onChange([]) }, allLabel),
              h('button', { type: 'button', className: 'jira-button jira-button-small jira-button-primary', onClick: () => setOpen(false) }, doneLabel),
            ),
          )
          : null,
      )
    }

    /**
     * Format a byte count for an attachment row.
     * @param {number} size bytes.
     * @returns {string} the readable size, or an empty string.
     */
    function formatBytes(size) {
      if (!Number.isFinite(size) || size <= 0) return ''
      const units = ['B', 'KB', 'MB', 'GB']
      let value = size
      let unit = 0
      while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit += 1 }
      return `${value >= 10 || unit === 0 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`
    }

    /**
     * Cut a long string for a prompt or a row.
     * @param {unknown} value source text.
     * @param {number} limit maximum code units kept.
     * @returns {string} the trimmed text.
     */
    function truncateText(value, limit) {
      const text = typeof value === 'string' ? value.trim() : ''
      return text.length <= limit ? text : `${text.slice(0, limit)}…`
    }

    /**
     * Build the host URL of one attachment.
     * @param {string} id Jira attachment id.
     * @param {string} name file name, used for the download name.
     * @param {boolean} download whether the response must be a download.
     * @returns {string} the same-origin URL.
     */
    function attachmentProxyUrl(id, name, download) {
      const query = new URLSearchParams({ id: String(id), name: name || 'attachment' })
      if (download) query.set('download', '1')
      return `${ATTACHMENT_PATH}?${query.toString()}`
    }

    /** Tags Jira's rendered description may use; other tags are unwrapped. */
    const ALLOWED_TAGS = new Set([
      'A', 'B', 'BLOCKQUOTE', 'BR', 'CODE', 'DEL', 'DIV', 'EM', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
      'HR', 'I', 'IMG', 'LI', 'OL', 'P', 'PRE', 'S', 'SPAN', 'STRONG', 'TABLE', 'TBODY', 'TD', 'TH',
      'THEAD', 'TR', 'U', 'UL',
    ])

    /** URL shapes a rendered link or image may keep. */
    const SAFE_URL = /^(https?:|mailto:|\/)/i

    /**
     * Turn one Jira attachment URL into the host proxy URL, or keep a safe one.
     * @param {string} raw URL from Jira's rendered HTML.
     * @returns {string} a URL the browser may load, or an empty string.
     */
    function proxiedUrl(raw, siteUrl) {
      const value = typeof raw === 'string' ? raw.trim() : ''
      if (value === '') return ''
      const secure = /\/secure\/attachment\/(\d+)(?:\/([^?#]*))?/.exec(value)
      if (secure !== null) {
        let name = 'attachment'
        try { name = decodeURIComponent(secure[2] ?? 'attachment') } catch { name = 'attachment' }
        return attachmentProxyUrl(secure[1], name, false)
      }
      const rest = /\/rest\/api\/2\/attachment\/content\/(\d+)/.exec(value)
      if (rest !== null) return attachmentProxyUrl(rest[1], 'attachment', false)
      if (!SAFE_URL.test(value)) return ''
      return value.startsWith('/') && typeof siteUrl === 'string' && siteUrl !== '' ? `${siteUrl}${value}` : value
    }

    /**
     * Convert Jira's rendered HTML into React nodes with an allowlist, so no
     * script, event handler, or external style from the page reaches the DOM.
     * @param {unknown} html rendered description or comment body.
     * @param {string} [siteUrl] Jira site, used to resolve relative links.
     * @returns {React.ReactNode[] | null} the nodes, or null when there is nothing usable.
     */
    function sanitizeHtml(html, siteUrl) {
      if (typeof html !== 'string' || html.trim() === '') return null
      if (typeof window === 'undefined' || typeof window.DOMParser !== 'function') return null
      let body
      try {
        body = new window.DOMParser().parseFromString(html, 'text/html').body
      } catch {
        return null
      }
      if (body === null) return null
      let key = 0
      const convert = node => {
        if (node.nodeType === 3) return node.nodeValue
        if (node.nodeType !== 1) return null
        const tag = node.tagName.toUpperCase()
        if (tag === 'SCRIPT' || tag === 'STYLE') return null
        if (!ALLOWED_TAGS.has(tag)) {
          const children = []
          node.childNodes.forEach(child => {
            const value = convert(child)
            if (value !== null) children.push(value)
          })
          return children.length === 0 ? null : h(React.Fragment, { key: `f-${key++}` }, ...children)
        }
        const props = { key: `n-${key++}` }
        node.getAttributeNames().forEach(name => {
          const attr = name.toLowerCase()
          const value = node.getAttribute(name)
          if (value === null) return
          if (attr === 'href') {
            const link = value.trim()
            if (SAFE_URL.test(link)) {
              props.href = link.startsWith('/') && typeof siteUrl === 'string' && siteUrl !== '' ? `${siteUrl}${link}` : link
            }
          } else if (attr === 'src') {
            const source = proxiedUrl(value, siteUrl)
            if (source !== '') props.src = source
          } else if (attr === 'alt' || attr === 'title' || attr === 'colspan' || attr === 'rowspan'
            || attr === 'width' || attr === 'height') {
            props[attr] = value
          } else if (attr === 'style') {
            const color = /(?:^|;)\s*color\s*:\s*([^;]+)/i.exec(value)
            if (color !== null) props.style = { color: color[1].trim() }
          }
        })
        if (tag === 'A' && props.href !== undefined) {
          props.target = '_blank'
          props.rel = 'noreferrer noopener'
        }
        if (tag === 'IMG') {
          if (props.src === undefined) return null
          props.loading = 'lazy'
          props.style = { maxWidth: '100%', height: 'auto', borderRadius: '4px' }
        }
        const children = []
        node.childNodes.forEach(child => {
          const value = convert(child)
          if (value !== null) children.push(value)
        })
        return h(tag.toLowerCase(), props, ...children)
      }
      const out = []
      body.childNodes.forEach(node => {
        const value = convert(node)
        if (value !== null) out.push(value)
      })
      return out.length === 0 ? null : out
    }

    /**
     * Build the panel body bound to its plugin context.
     * @param {object} ctx client plugin context, used for locale only.
     * @returns {Function} the slot component.
     */
    function createJiraPanel(ctx) {
      /**
       * @param {{useTabInfo?: Function, t?: Function}} props slot props.
       * @returns {React.ReactElement} the panel.
       */
      return function JiraPanel({ useTabInfo, t, sessionId }) {
        const info = typeof useTabInfo === 'function' ? useTabInfo() : undefined
        const signal = info?.tab?.signal
        const tabActions = info?.tab?.actions
        const localeId = useLocaleId(ctx)
        const translate = translateOf(t)

        /** One of `opening`, `setup`, `ready`, or `failed`. */
        const [phase, setPhase] = React.useState('opening')
        const [bootError, setBootError] = React.useState(null)
        const [bootAttempt, setBootAttempt] = React.useState(0)
        const [connection, setConnection] = React.useState(null)
        const [setupSite, setSetupSite] = React.useState(DEFAULT_SITE)
        const [setupPat, setSetupPat] = React.useState('')
        const [setupBusy, setSetupBusy] = React.useState(false)
        const [setupError, setSetupError] = React.useState(null)
        const [query, setQuery] = React.useState('')
        const [filters, setFilters] = React.useState(DEFAULT_FILTERS)
        const [meta, setMeta] = React.useState(null)
        const [metaError, setMetaError] = React.useState(null)
        const [advanced, setAdvanced] = React.useState(false)
        const [analyzeOpen, setAnalyzeOpen] = React.useState(false)
        const [list, setList] = React.useState(null)
        const [listError, setListError] = React.useState(null)
        const [listLoading, setListLoading] = React.useState(null)
        const [screen, setScreen] = React.useState('list')
        const [issueKey, setIssueKey] = React.useState(null)
        const [detail, setDetail] = React.useState(null)
        const [detailError, setDetailError] = React.useState(null)
        const [detailLoading, setDetailLoading] = React.useState(false)
        const [commentText, setCommentText] = React.useState('')
        const [commentBusy, setCommentBusy] = React.useState(false)
        const [transitionId, setTransitionId] = React.useState('')
        const [transitionBusy, setTransitionBusy] = React.useState(false)
        const [actionError, setActionError] = React.useState(null)
        const [notice, setNotice] = React.useState(null)

        const listGeneration = React.useRef(0)
        const detailGeneration = React.useRef(0)
        /** The pasted query last submitted, which refresh repeats. */
        const searchTerm = React.useRef('')
        /** The stored site, so a mid-session rejection can pre-fill the form. */
        const siteRef = React.useRef(DEFAULT_SITE)

        /**
         * Read one search page into the list, replacing it or appending to it.
         * @param {Record<string, unknown>} args host search arguments.
         * @param {'replace' | 'append'} mode how the page joins the list.
         * @param {AbortSignal} [ctrlSignal] request cancellation.
         */
        async function loadPage(args, mode, ctrlSignal) {
          const generation = ++listGeneration.current
          setListLoading(mode)
          setListError(null)
          try {
            const value = await callHost('search', args, ctrlSignal ?? signal)
            if (generation !== listGeneration.current) return
            if (typeof args.query === 'string' && mode === 'replace') searchTerm.current = args.query
            const issues = Array.isArray(value?.issues) ? value.issues : []
            const total = typeof value?.total === 'number' ? value.total : issues.length
            setList(current => {
              if (mode === 'append' && current !== null) {
                return {
                  jql: value?.jql ?? current.jql,
                  filterName: value?.filterName ?? current.filterName,
                  issues: current.issues.concat(issues),
                  total,
                }
              }
              return { jql: value?.jql ?? '', filterName: value?.filterName ?? null, issues, total }
            })
          } catch (error) {
            if (generation !== listGeneration.current || isAbort(error)) return
            if (error?.code === 'not-connected') {
              setPhase('setup')
              return
            }
            if (error?.code === 'invalid-credentials') {
              setSetupSite(siteRef.current)
              setSetupError(error)
              setPhase('setup')
              return
            }
            setListError(error)
          } finally {
            if (generation === listGeneration.current) setListLoading(null)
          }
        }

        /**
         * Run the query the filter box currently holds.
         * @param {string} raw the filter box value.
         */
        function runQuery(raw) {
          void loadPage({ query: raw, startAt: 0 }, 'replace')
        }

        /**
         * Run the structured filter bar from its first page.
         * @param {Record<string, any>} [next] the filter state to run; defaults to the bar's current state.
         */
        function runFilters(next = filters) {
          const value = {
            projects: next.projects.slice(),
            issueTypes: next.issueTypes.slice(),
            statuses: next.statuses.slice(),
            priorities: next.priorities.slice(),
            assignee: next.assignee,
            text: next.text.trim(),
          }
          searchTerm.current = ''
          setList(null)
          void loadPage({ filters: value, startAt: 0 }, 'replace')
        }

        /** Clear every filter and read the default list again. */
        function resetFilters() {
          const empty = {
            projects: [], issueTypes: [], statuses: [], priorities: [], assignee: 'currentUser', text: '',
          }
          setFilters(empty)
          setQuery('')
          setAdvanced(false)
          searchTerm.current = ''
          setList(null)
          void loadPage({ filters: empty, startAt: 0 }, 'replace')
        }

        /** Read the next page of the current query. */
        function loadMore() {
          if (list === null || listLoading !== null) return
          void loadPage({ jql: list.jql, filterName: list.filterName, startAt: list.issues.length }, 'append')
        }

        /** Re-read the first page of the current query. */
        function refreshList() {
          if (list !== null) void loadPage({ jql: list.jql, filterName: list.filterName, startAt: 0 }, 'replace')
          else void loadPage({ query: searchTerm.current, startAt: 0 }, 'replace')
        }

        /**
         * Read one issue with its comments and available transitions.
         * A comments or transitions failure does not hide the issue itself.
         * @param {string} key issue key.
         * @param {AbortSignal} ctrlSignal request cancellation.
         * @returns {Promise<Record<string, any>>} the bundle the detail view draws.
         */
        async function loadIssueBundle(key, ctrlSignal) {
          const [issueResult, commentsResult, transitionsResult] = await Promise.allSettled([
            callHost('issue', { key }, ctrlSignal),
            callHost('comments', { key }, ctrlSignal),
            callHost('transitions', { key }, ctrlSignal),
          ])
          if (issueResult.status === 'rejected') throw issueResult.reason
          return {
            issue: issueResult.value,
            comments: commentsResult.status === 'fulfilled' ? commentsResult.value : null,
            commentsError: commentsResult.status === 'rejected' ? commentsResult.reason : null,
            transitions: transitionsResult.status === 'fulfilled' && Array.isArray(transitionsResult.value)
              ? transitionsResult.value
              : [],
            transitionsError: transitionsResult.status === 'rejected' ? transitionsResult.reason : null,
          }
        }

        /**
         * Open one issue in the detail view.
         * @param {string} key issue key.
         */
        async function openIssue(key) {
          const generation = ++detailGeneration.current
          setScreen('issue')
          setIssueKey(key)
          setDetail(null)
          setDetailError(null)
          setActionError(null)
          setNotice(null)
          setCommentText('')
          setTransitionId('')
          setDetailLoading(true)
          try {
            const value = await loadIssueBundle(key, signal)
            if (generation !== detailGeneration.current) return
            setDetail(value)
            setTransitionId('')
          } catch (error) {
            if (generation !== detailGeneration.current || isAbort(error)) return
            setDetailError(error)
          } finally {
            if (generation === detailGeneration.current) setDetailLoading(false)
          }
        }

        /** Re-read the open issue after the user changed it. */
        async function refreshDetail() {
          const key = issueKey
          if (key === null) return
          const generation = ++detailGeneration.current
          setDetailLoading(true)
          try {
            const value = await loadIssueBundle(key, signal)
            if (generation !== detailGeneration.current) return
            setDetail(value)
            setDetailError(null)
            setTransitionId(previous => (value.transitions.some(transition => transition.id === previous) ? previous : ''))
          } catch (error) {
            if (generation !== detailGeneration.current || isAbort(error)) return
            setDetailError(error)
          } finally {
            if (generation === detailGeneration.current) setDetailLoading(false)
          }
        }

        /** Post the comment composer's text, then re-read the issue. */
        async function submitComment() {
          const key = issueKey
          const text = commentText.trim()
          if (key === null || text === '' || commentBusy) return
          setCommentBusy(true)
          setActionError(null)
          setNotice(null)
          try {
            await callHost('comment', { key, body: text }, signal)
            setCommentText('')
            setNotice(translate('notice.commentAdded'))
            await refreshDetail()
          } catch (error) {
            if (!isAbort(error)) setActionError(error)
          } finally {
            setCommentBusy(false)
          }
        }

        /** Apply the selected transition, then re-read the issue and the list. */
        async function submitTransition() {
          const key = issueKey
          if (key === null || transitionId === '' || transitionBusy) return
          const id = transitionId
          setTransitionBusy(true)
          setActionError(null)
          setNotice(null)
          try {
            await callHost('transition', { key, transitionId: id }, signal)
            setNotice(translate('notice.transitioned'))
            setTransitionId('')
            await refreshDetail()
            if (list !== null) void loadPage({ jql: list.jql, filterName: list.filterName, startAt: 0 }, 'replace')
          } catch (error) {
            if (!isAbort(error)) setActionError(error)
          } finally {
            setTransitionBusy(false)
          }
        }

        /** Verify and store the connection form's values, then open the list. */
        async function saveConnection(event) {
          if (typeof event?.preventDefault === 'function') event.preventDefault()
          if (setupBusy) return
          if (setupSite.trim() === '') {
            setSetupError({ code: 'setup', message: translate('setup.errorSite') })
            return
          }
          if (setupPat.trim() === '') {
            setSetupError({ code: 'setup', message: translate('setup.errorPat') })
            return
          }
          setSetupBusy(true)
          setSetupError(null)
          try {
            const value = await callHost('connect', { siteUrl: setupSite, pat: setupPat }, signal)
            const siteUrl = typeof value?.siteUrl === 'string' && value.siteUrl !== '' ? value.siteUrl : setupSite
            siteRef.current = siteUrl
            setConnection({ siteUrl, account: value?.account ?? null })
            setSetupPat('')
            setBootError(null)
            setList(null)
            setListError(null)
            setScreen('list')
            setPhase('ready')
            searchTerm.current = ''
            setFilters(DEFAULT_FILTERS)
            const defaultJql = typeof value?.defaultJql === 'string' ? value.defaultJql.trim() : ''
            if (defaultJql !== '') {
              setQuery(defaultJql)
              setAdvanced(true)
            } else {
              setQuery('')
              setAdvanced(false)
            }
            await loadPage({ query: defaultJql, startAt: 0 }, 'replace')
          } catch (error) {
            if (!isAbort(error)) setSetupError(error)
          } finally {
            setSetupBusy(false)
          }
        }

        /** Open the connection form pre-filled with the current site. */
        function openSettings() {
          setSetupSite(connection?.siteUrl ?? DEFAULT_SITE)
          setSetupPat('')
          setSetupError(null)
          setPhase('setup')
        }

        /** Leave the connection form without changing the stored connection. */
        function cancelSettings() {
          setSetupError(null)
          setSetupPat('')
          setPhase('ready')
        }

        /** Open the list from the detail view. */
        function backToList() {
          detailGeneration.current += 1
          setScreen('list')
          setIssueKey(null)
          setDetail(null)
          setDetailError(null)
          setActionError(null)
          setNotice(null)
          setDetailLoading(false)
        }

        // Opening state: ask the host whether a connection exists and which
        // account it speaks for, then start on the list. The tab's signal ends
        // the read when the occurrence disappears.
        React.useEffect(() => {
          let cancelled = false
          const controller = new AbortController()
          const abort = () => { controller.abort() }
          if (signal !== undefined) {
            if (signal.aborted) controller.abort()
            else signal.addEventListener('abort', abort, { once: true })
          }
          setPhase('opening')
          setBootError(null)
          void (async () => {
            try {
              const status = await callHost('status', {}, controller.signal)
              if (cancelled) return
              if (status?.configured === true) {
                setConnection({ siteUrl: status.siteUrl, account: status.account ?? null })
                siteRef.current = typeof status.siteUrl === 'string' && status.siteUrl !== '' ? status.siteUrl : DEFAULT_SITE
                setPhase('ready')
                const defaultJql = typeof status.defaultJql === 'string' ? status.defaultJql.trim() : ''
                if (defaultJql !== '') {
                  setQuery(defaultJql)
                  setAdvanced(true)
                  await loadPage({ query: defaultJql, startAt: 0 }, 'replace', controller.signal)
                } else {
                  await loadPage({ query: '', startAt: 0 }, 'replace', controller.signal)
                }
              } else {
                setSetupSite(status?.defaultSite ?? DEFAULT_SITE)
                setPhase('setup')
              }
            } catch (error) {
              if (cancelled || isAbort(error)) return
              if (error?.code === 'invalid-credentials') {
                setSetupSite(error.details?.siteUrl ?? DEFAULT_SITE)
                setSetupError(error)
                setPhase('setup')
              } else {
                setBootError(error)
                setPhase('failed')
              }
            }
          })()
          return () => {
            cancelled = true
            controller.abort()
            signal?.removeEventListener('abort', abort)
          }
        }, [bootAttempt])

        // Filter options: read once per connection, and never block the list.
        React.useEffect(() => {
          if (connection === null) return undefined
          let cancelled = false
          setMeta(null)
          setMetaError(null)
          void (async () => {
            try {
              const value = await callHost('meta', {}, signal)
              if (!cancelled) setMeta(value ?? null)
            } catch (error) {
              if (!cancelled && !isAbort(error)) setMetaError(error)
            }
          })()
          return () => { cancelled = true }
        }, [connection])

        // The kit's refresh command reloads whichever view is showing.
        React.useEffect(() => {
          if (tabActions === undefined || typeof tabActions.bindCommands !== 'function') return undefined
          return tabActions.bindCommands({
            refresh: () => {
              if (screen === 'issue') void refreshDetail()
              else refreshList()
            },
          })
        }, [tabActions, screen])

        /** @returns {React.ReactElement} the panel's header. */
        function renderHeader() {
          const subtitle = connection?.account?.displayName || connection?.siteUrl || ''
          return h('div', { className: 'jira-header' },
            screen === 'issue'
              ? h('button', {
                type: 'button', className: 'jira-icon-button', 'aria-label': translate('back'), title: translate('back'),
                onClick: backToList,
              }, h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
                h('path', { d: 'M10 3 5 8l5 5', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' })))
              : null,
            h('div', { className: 'jira-header-text' },
              h('div', { className: 'jira-header-title' }, screen === 'issue' ? (issueKey ?? translate('chipTitle')) : translate('title')),
              subtitle === '' ? null : h('div', { className: 'jira-header-sub' }, subtitle),
            ),
            h('button', {
              type: 'button', className: 'jira-icon-button', 'aria-label': translate('refresh'), title: translate('refresh'),
              disabled: phase !== 'ready' || (screen === 'list' ? listLoading !== null : detailLoading),
              onClick: () => { if (screen === 'issue') { void refreshDetail() } else { refreshList() } },
            }, h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
              h('path', { d: 'M13 8a5 5 0 1 1-1.5-3.6M13 2.5V6h-3.5', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' }))),
            h('button', {
              type: 'button', className: 'jira-icon-button', 'aria-label': translate('settings'), title: translate('settings'),
              disabled: phase === 'opening' || phase === 'setup',
              onClick: openSettings,
            }, h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
              h('circle', { cx: 8, cy: 8, r: 2.2, stroke: 'currentColor', strokeWidth: 1.4 }),
              h('path', { d: 'M8 1.8v1.7M8 12.5v1.7M1.8 8h1.7M12.5 8h1.7M3.6 3.6l1.2 1.2M11.2 11.2l1.2 1.2M12.4 3.6l-1.2 1.2M4.8 11.2l-1.2 1.2', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' }))),
          )
        }

        /** @returns {React.ReactElement} the connection form. */
        function renderSetup() {
          const canCancel = connection !== null
          return h('div', { className: 'jira-scroll' },
            h('form', { className: 'jira-form', onSubmit: saveConnection },
              h('div', { className: 'jira-form-title' }, translate('setup.title')),
              h('p', { className: 'jira-hint' }, translate('setup.hint')),
              h('label', { className: 'jira-label' },
                translate('setup.site'),
                h('input', {
                  className: 'jira-input', type: 'text', inputMode: 'url', value: setupSite, autoComplete: 'off', spellCheck: false,
                  placeholder: translate('setup.sitePlaceholder'),
                  onChange: event => setSetupSite(event.target.value),
                }),
              ),
              h('label', { className: 'jira-label' },
                translate('setup.pat'),
                h('input', {
                  className: 'jira-input', type: 'password', value: setupPat, autoComplete: 'off', spellCheck: false,
                  placeholder: translate('setup.patPlaceholder'),
                  onChange: event => setSetupPat(event.target.value),
                }),
              ),
              setupError === null ? null : h(Failure, { error: setupError, t: translate }),
              h('div', { className: 'jira-actions' },
                h('button', { type: 'submit', className: 'jira-button jira-button-primary', disabled: setupBusy },
                  setupBusy ? translate('setup.connecting') : translate('setup.connect')),
                canCancel
                  ? h('button', { type: 'button', className: 'jira-button', disabled: setupBusy, onClick: cancelSettings }, translate('setup.cancel'))
                  : null,
              ),
            ),
          )
        }

        /** Compose the analysis prompt from the open issue and its latest comments. */
        function analysisPrompt() {
          const issue = detail?.issue
          if (issue === null || issue === undefined) return ''
          const chinese = localeId !== 'en'
          const status = issue.status?.name ?? ''
          const priority = issue.priority?.name ?? ''
          const lines = []
          if (chinese) {
            lines.push(`先调用 skill 工具加载 ${ANALYSIS_SKILL}，按它的步骤分析这个 Jira issue。`)
            lines.push(`如需最新数据，调用 jira_issue 工具（key: ${issue.key}）。`)
            lines.push('', `Jira issue：${issue.key} ${issue.summary}`)
            lines.push(`状态：${status || '—'}；类型：${issue.issuetype || '—'}；优先级：${priority || '—'}；经办人：${issue.assignee || '—'}`)
            if (issue.description !== '') lines.push('', '描述：', truncateText(issue.description, 2000))
          } else {
            lines.push(`First load the ${ANALYSIS_SKILL} skill with the skill tool and follow its steps to analyze this Jira issue.`)
            lines.push(`For live data, call the jira_issue tool (key: ${issue.key}).`)
            lines.push('', `Jira issue: ${issue.key} ${issue.summary}`)
            lines.push(`Status: ${status || '-'}; Type: ${issue.issuetype || '-'}; Priority: ${priority || '-'}; Assignee: ${issue.assignee || '-'}`)
            if (issue.description !== '') lines.push('', 'Description:', truncateText(issue.description, 2000))
          }
          const comments = Array.isArray(detail?.comments?.comments) ? detail.comments.comments.slice(-5) : []
          if (comments.length > 0) {
            lines.push('', chinese ? '最近评论：' : 'Recent comments:')
            comments.forEach(comment => lines.push(`- ${comment.author || (chinese ? '（未知）' : 'unknown')}: ${truncateText(comment.body, 300)}`))
          }
          if (Array.isArray(issue.attachments) && issue.attachments.length > 0) {
            lines.push('', `${chinese ? '附件' : 'Attachments'}: ${issue.attachments.map(attachment => attachment.filename).join(chinese ? '、' : ', ')}`)
          }
          lines.push('', chinese
            ? '要求：只分析、不修改 Jira。请给出问题定位、影响面、复现/验证步骤和修复建议。'
            : 'Requirements: analyze only; do not modify Jira. Cover the root cause, impact, reproduction or verification steps, and a suggested fix.')
          return lines.join('\n')
        }

        /** Send the analysis prompt into the current Session. */
        async function analyzeCurrent() {
          const prompt = analysisPrompt()
          if (prompt === '' || sessionId === undefined) return
          setActionError(null)
          setNotice(null)
          try {
            const binding = typeof ctx.sessions?.binding === 'function' ? ctx.sessions.binding(sessionId) : undefined
            if (binding === undefined) throw new Error('The Session is not loaded.')
            const result = await binding.session.prompt([{ type: 'text', text: prompt }], 'queue')
            if (result?.ok !== true) throw new Error(result?.error?.message ?? 'The prompt was refused.')
            setNotice(translate('analyze.sent'))
          } catch {
            setActionError({ code: 'analyze', message: translate('analyze.failed') })
          }
        }

        /** Open a new Session with the analysis prompt in its composer. */
        function analyzeNew() {
          const prompt = analysisPrompt()
          if (prompt === '') return
          setActionError(null)
          setNotice(null)
          try {
            if (typeof ctx.uiWorkspace?.startSession !== 'function') throw new Error('Workspace service is unavailable.')
            ctx.uiWorkspace.startSession(undefined, { prompt, whenDraftExists: 'append' })
            setNotice(translate('analyze.draft'))
          } catch {
            setActionError({ code: 'analyze', message: translate('analyze.failed') })
          }
        }

        /** Copy the analysis prompt to the clipboard. */
        async function copyPrompt() {
          const prompt = analysisPrompt()
          if (prompt === '') return
          setActionError(null)
          try {
            await navigator.clipboard.writeText(prompt)
            setNotice(translate('analyze.copied'))
          } catch {
            setActionError({ code: 'analyze', message: translate('analyze.failed') })
          }
        }

        /** @returns {React.ReactElement} the filter bar above the issue list. */
        function renderFilterBar() {
          if (advanced) {
            return h('div', { className: 'jira-filter' },
              h('input', {
                className: 'jira-control', type: 'text', value: query, spellCheck: false,
                'aria-label': translate('filter.label'),
                placeholder: translate('filter.placeholder'),
                onChange: event => setQuery(event.target.value),
                onKeyDown: event => {
                  if (event.key !== 'Enter') return
                  event.preventDefault()
                  runQuery(event.currentTarget.value)
                },
              }),
              h('div', { className: 'jira-actions' },
                h('button', {
                  type: 'button', className: 'jira-button jira-button-primary', disabled: listLoading !== null,
                  onClick: () => runQuery(query),
                }, translate('filter.query')),
                h('button', { type: 'button', className: 'jira-button', onClick: () => setAdvanced(false) }, translate('filters.basic')),
              ),
            )
          }
          const projects = Array.isArray(meta?.projects) ? meta.projects : []
          const namesOf = value => (Array.isArray(value) ? value : [])
            .map(item => item?.name)
            .filter(name => typeof name === 'string' && name !== '')
          const issueTypes = namesOf(meta?.issueTypes)
          const statuses = namesOf(meta?.statuses)
          const priorities = namesOf(meta?.priorities)
          const any = translate('filters.all')
          const assigneeMode = filters.assignee === 'currentUser' || filters.assignee === 'all'
            ? filters.assignee
            : 'custom'
          return h('div', { className: 'jira-filters' },
            h('div', { className: 'jira-filter-grid' },
              h('label', { className: 'jira-field' },
                h('span', { className: 'jira-field-label' }, translate('filters.project')),
                h('select', {
                  className: 'jira-control jira-select', value: filters.projects[0] ?? '',
                  onChange: event => setFilters(current => ({
                    ...current, projects: event.target.value === '' ? [] : [event.target.value],
                  })),
                },
                  h('option', { value: '' }, any),
                  projects.map(project => h('option', { key: project.key, value: project.key }, project.key + ' · ' + project.name)),
                ),
              ),
              h(MultiSelect, {
                label: translate('filters.issueType'), options: issueTypes, selected: filters.issueTypes,
                allLabel: any, doneLabel: translate('filters.done'),
                onChange: next => setFilters(current => ({ ...current, issueTypes: next })),
              }),
              h(MultiSelect, {
                label: translate('filters.status'), options: statuses, selected: filters.statuses,
                allLabel: any, doneLabel: translate('filters.done'),
                onChange: next => setFilters(current => ({ ...current, statuses: next })),
              }),
              h('label', { className: 'jira-field' },
                h('span', { className: 'jira-field-label' }, translate('filters.assignee')),
                h('select', {
                  className: 'jira-control jira-select', value: assigneeMode,
                  onChange: event => setFilters(current => ({
                    ...current,
                    assignee: event.target.value === 'custom'
                      ? (current.assignee === 'currentUser' || current.assignee === 'all' ? '' : current.assignee)
                      : event.target.value,
                  })),
                },
                  h('option', { value: 'currentUser' }, translate('filters.currentUser')),
                  h('option', { value: 'all' }, any),
                  h('option', { value: 'custom' }, translate('filters.customUser')),
                ),
                assigneeMode === 'custom'
                  ? h('input', {
                    className: 'jira-control', type: 'text', value: filters.assignee,
                    placeholder: translate('filters.userPlaceholder'), spellCheck: false,
                    onChange: event => setFilters(current => ({ ...current, assignee: event.target.value })),
                  })
                  : null,
              ),
              h(MultiSelect, {
                label: translate('filters.priority'), options: priorities, selected: filters.priorities,
                allLabel: any, doneLabel: translate('filters.done'),
                onChange: next => setFilters(current => ({ ...current, priorities: next })),
              }),
              h('label', { className: 'jira-field jira-field-wide' },
                h('span', { className: 'jira-field-label' }, translate('filters.text')),
                h('input', {
                  className: 'jira-control', type: 'text', value: filters.text, spellCheck: false,
                  placeholder: translate('filters.textPlaceholder'),
                  onChange: event => setFilters(current => ({ ...current, text: event.target.value })),
                  onKeyDown: event => {
                    if (event.key !== 'Enter') return
                    event.preventDefault()
                    runFilters()
                  },
                }),
              ),
            ),
            h('div', { className: 'jira-actions jira-filter-actions' },
              h('button', {
                type: 'button', className: 'jira-button jira-button-primary', disabled: listLoading !== null,
                onClick: () => runFilters(),
              }, translate('filters.search')),
              h('button', {
                type: 'button', className: 'jira-button', disabled: listLoading !== null,
                onClick: resetFilters,
              }, translate('filters.reset')),
              h('button', {
                type: 'button', className: 'jira-button jira-button-quiet',
                onClick: () => setAdvanced(true),
              }, translate('filters.advanced')),
            ),
            metaError !== null
              ? h('span', { className: 'jira-hint' }, translate('filters.optionsFailed'))
              : (meta === null && connection !== null
                ? h('span', { className: 'jira-hint' }, translate('filters.loadingOptions'))
                : null),
            list !== null && list.filterName !== null
              ? h('span', { className: 'jira-hint jira-filter-name' }, translate('filter.saved', { name: list.filterName }))
              : null,
          )
        }
        /** @returns {React.ReactElement} the issue list with its filter bar. */
        function renderList() {
          const issues = list === null ? [] : list.issues
          const total = list === null ? 0 : list.total
          return h('div', { className: 'jira-scroll' },
            renderFilterBar(),
            listError === null ? null : h(Failure, { error: listError, t: translate, onRetry: refreshList }),
            listLoading === 'replace' && list === null ? h(Loading, { label: translate('list.loading') }) : null,
            list !== null && issues.length === 0 && listLoading === null
              ? h('div', { className: 'jira-empty' }, translate('list.empty'))
              : null,
            list === null
              ? null
              : h('ul', { className: 'jira-list' }, issues.map(issue => h('li', { key: issue.key },
                h('button', { type: 'button', className: 'jira-row', onClick: () => void openIssue(issue.key) },
                  h('span', { className: 'jira-row-top' },
                    h('span', { className: 'jira-row-key' }, issue.key),
                    h('span', { className: 'jira-row-title', title: issue.summary }, issue.summary === '' ? translate('list.untitled') : issue.summary),
                  ),
                  h('span', { className: 'jira-row-meta' },
                    h(StatusChip, { status: issue.status, fallback: translate('list.unknownStatus') }),
                    h('span', { className: issue.priority === null ? 'jira-priority jira-priority-none' : 'jira-priority' },
                      issue.priority === null || issue.priority.name === '' ? translate('list.noPriority') : issue.priority.name),
                    h('span', {
                      className: 'jira-row-time',
                      title: formatDateTime(issue.updated, localeId),
                    }, formatRelative(issue.updated, localeId)),
                  ),
                ),
              ))),
            list !== null && issues.length > 0 && issues.length < total
              ? h('div', { className: 'jira-more' },
                h('span', { className: 'jira-hint' }, translate('list.progress', { loaded: issues.length, total })),
                h('button', {
                  type: 'button', className: 'jira-button', disabled: listLoading !== null, onClick: loadMore,
                }, listLoading === 'append' ? translate('list.loadingMore') : translate('list.more')),
              )
              : null,
          )
        }

        /** @returns {React.ReactElement} the open issue's detail, comments, and actions. */
        function renderDetail() {
          const issue = detail?.issue ?? null
          const comments = detail?.comments ?? null
          const transitions = Array.isArray(detail?.transitions) ? detail.transitions : []
          const currentStatusName = issue?.status?.name ?? ''
          // A status dropdown offers the statuses the workflow can move to; a
          // transition whose target is the current status changes nothing.
          const nextTransitions = transitions.filter(transition => {
            const target = transition.to?.name ?? ''
            return target !== '' && target !== currentStatusName
          })
          const attachments = Array.isArray(issue?.attachments) ? issue.attachments : []
          const renderedComments = Array.isArray(comments?.comments) ? comments.comments : []
          return h('div', { className: 'jira-scroll' },
            detailLoading && detail === null ? h(Loading, { label: translate('detail.loading') }) : null,
            detailError === null ? null : h(Failure, {
              error: detailError, t: translate,
              onRetry: () => { if (issueKey !== null) void openIssue(issueKey) },
            }),
            detail === null ? null : h(React.Fragment, null,
              h('div', { className: 'jira-detail-head' },
                h('div', { className: 'jira-detail-heading' },
                  h('div', { className: 'jira-detail-key' },
                    issue.key,
                    issue.project?.name ? ` · ${issue.project.name}` : '',
                    issue.issuetype !== '' ? ` · ${issue.issuetype}` : ''),
                  h('div', { className: 'jira-detail-title' }, issue.summary === '' ? translate('list.untitled') : issue.summary),
                ),
                h('div', { className: 'jira-detail-actions' },
                  connection?.siteUrl
                    ? h('a', {
                      className: 'jira-button jira-button-small jira-link-button',
                      href: `${connection.siteUrl}/browse/${issue.key}`,
                      target: '_blank', rel: 'noreferrer noopener',
                      title: translate('openInJira'),
                    }, translate('openInJira'))
                    : null,
                  h('button', {
                    type: 'button', className: 'jira-button jira-button-small jira-button-primary',
                    'aria-expanded': analyzeOpen,
                    onClick: () => setAnalyzeOpen(value => !value),
                  }, translate('analyze.button')),
                  analyzeOpen
                    ? h('div', { className: 'jira-menu' },
                      h('button', {
                        type: 'button', className: 'jira-menu-item', disabled: sessionId === undefined,
                        onClick: () => { setAnalyzeOpen(false); void analyzeCurrent() },
                      }, translate('analyze.current')),
                      h('button', {
                        type: 'button', className: 'jira-menu-item',
                        onClick: () => { setAnalyzeOpen(false); analyzeNew() },
                      }, translate('analyze.new')),
                      h('button', {
                        type: 'button', className: 'jira-menu-item',
                        onClick: () => { setAnalyzeOpen(false); void copyPrompt() },
                      }, translate('analyze.copy')),
                    )
                    : null,
                ),
              ),
              h('div', { className: 'jira-fields' },
                h(Field, { label: translate('field.status') },
                  nextTransitions.length === 0
                    ? h(StatusChip, { status: issue.status, fallback: translate('list.unknownStatus') })
                    : h('div', { className: 'jira-status-edit' },
                      h('select', {
                        className: 'jira-control jira-select jira-status-select',
                        value: transitionId,
                        'aria-label': translate('field.status'),
                        disabled: transitionBusy,
                        onChange: event => setTransitionId(event.target.value),
                      },
                        h('option', { value: '' }, currentStatusName === '' ? translate('list.unknownStatus') : currentStatusName),
                        nextTransitions.map(transition => h('option', { key: transition.id, value: transition.id },
                          transition.to.name)),
                      ),
                      transitionId === ''
                        ? null
                        : h('button', {
                          type: 'button', className: 'jira-status-confirm', disabled: transitionBusy,
                          title: translate('transition.submit'), 'aria-label': translate('transition.submit'),
                          onClick: () => void submitTransition(),
                        }, transitionBusy ? '…' : '✓'),
                    ),
                ),
                h(Field, { label: translate('field.priority') },
                  issue.priority === null || issue.priority.name === '' ? translate('field.none') : issue.priority.name),
                h(Field, { label: translate('field.assignee') }, issue.assignee === '' ? translate('field.none') : issue.assignee),
                h(Field, { label: translate('field.reporter') }, issue.reporter === '' ? translate('field.none') : issue.reporter),
                h(Field, { label: translate('field.updated') },
                  h('span', { title: formatDateTime(issue.updated, localeId) }, formatRelative(issue.updated, localeId)),
                ),
                h(Field, { label: translate('field.type') }, issue.issuetype === '' ? translate('field.none') : issue.issuetype),
              ),
              h('section', { className: 'jira-section' },
                h('h3', null, translate('detail.description')),
                (() => {
                  const rich = sanitizeHtml(issue.descriptionHtml, connection?.siteUrl)
                  return rich !== null
                    ? h('div', { className: 'jira-prose jira-rich' }, ...rich)
                    : h('p', { className: 'jira-prose' }, issue.description === '' ? translate('detail.descriptionEmpty') : issue.description)
                })(),
              ),
              attachments.length > 0
                ? h('section', { className: 'jira-section' },
                  h('h3', null, translate('detail.attachments', { count: attachments.length })),
                  h('div', { className: 'jira-attachments' }, attachments.map(attachment => h('div', { key: attachment.id, className: 'jira-attachment' },
                    /^image\//i.test(attachment.mimeType)
                      ? h('a', {
                        className: 'jira-attachment-preview',
                        href: attachmentProxyUrl(attachment.id, attachment.filename, true),
                        target: '_blank', rel: 'noreferrer noopener',
                      }, h('img', {
                        src: attachmentProxyUrl(attachment.id, attachment.filename, false),
                        alt: attachment.filename, loading: 'lazy',
                      }))
                      : null,
                    h('a', {
                      className: 'jira-attachment-link',
                      href: attachmentProxyUrl(attachment.id, attachment.filename, true),
                      download: attachment.filename, target: '_blank', rel: 'noreferrer noopener',
                    }, attachment.filename),
                    attachment.size > 0 ? h('span', { className: 'jira-attachment-size' }, formatBytes(attachment.size)) : null,
                  ))),
                )
                : null,
              h('section', { className: 'jira-section' },
                h('h3', null, comments === null
                  ? translate('detail.commentsTitle')
                  : translate('detail.comments', {
                    count: typeof comments.total === 'number' ? comments.total : renderedComments.length,
                  })),
                comments === null && detail.commentsError !== null
                  ? h(Failure, { error: detail.commentsError, t: translate, onRetry: () => void refreshDetail() })
                  : null,
                comments !== null && renderedComments.length === 0
                  ? h('p', { className: 'jira-hint' }, translate('detail.commentsEmpty'))
                  : null,
                comments === null
                  ? null
                  : h('div', { className: 'jira-comments' }, renderedComments.map(comment => h('div', { key: comment.id, className: 'jira-comment' },
                    h('div', { className: 'jira-comment-meta' },
                      h('span', { className: 'jira-comment-author' }, comment.author === '' ? translate('field.none') : comment.author),
                      h('span', { title: formatDateTime(comment.created, localeId) }, formatDateTime(comment.created, localeId)),
                    ),
                    (() => {
                      const rich = sanitizeHtml(comment.bodyHtml, connection?.siteUrl)
                      return rich !== null
                        ? h('div', { className: 'jira-prose jira-rich' }, ...rich)
                        : h('p', { className: 'jira-prose' }, comment.body)
                    })(),
                  ))),
                comments !== null && comments.omitted > 0
                  ? h('p', { className: 'jira-hint' }, translate('detail.commentsOmitted', {
                    shown: renderedComments.length, total: comments.total,
                  }))
                  : null,
                h('div', { className: 'jira-composer' },
                  h('textarea', {
                    className: 'jira-textarea', value: commentText, maxLength: MAX_COMMENT_CHARS,
                    placeholder: translate('comment.placeholder'), 'aria-label': translate('comment.placeholder'),
                    disabled: commentBusy,
                    onChange: event => setCommentText(event.target.value),
                  }),
                  h('div', { className: 'jira-actions' },
                    h('button', {
                      type: 'button', className: 'jira-button jira-button-primary',
                      disabled: commentBusy || commentText.trim() === '',
                      onClick: () => void submitComment(),
                    }, commentBusy ? translate('comment.sending') : translate('comment.send')),
                  ),
                ),
              ),
              actionError === null ? null : h(Failure, { error: actionError, t: translate }),
              notice === null ? null : h('p', { className: 'jira-success', role: 'status' }, notice),
            ),
          )
        }

        let body
        if (phase === 'opening') body = h(Loading, { label: translate('loading') })
        else if (phase === 'setup') body = renderSetup()
        else if (phase === 'failed') {
          body = h('div', { className: 'jira-scroll' },
            h(Failure, { error: bootError, t: translate, onRetry: () => setBootAttempt(attempt => attempt + 1) }))
        } else {
          body = screen === 'issue' ? renderDetail() : renderList()
        }

        return h('div', { className: 'jira-panel' }, renderHeader(), body)
      }
    }

    /**
     * Build the tab chip title: the issue glyph before the localized label.
     * @returns {Function} the title slot component.
     */
    function createJiraPanelTitle() {
      return function JiraPanelTitle({ useTabInfo, t }) {
        const info = typeof useTabInfo === 'function' ? useTabInfo() : undefined
        const translate = translateOf(t)
        const label = translate('chipTitle')
        return h(React.Fragment, null,
          h(JiraGlyph, { size: 16, className: 'jira-chip-glyph' }),
          typeof label === 'string' && label !== '' ? label : (info?.tab?.title ?? 'Jira'),
        )
      }
    }

    /** The panel's stylesheet: host theme tokens only, under this plugin's prefix. */
    const CSS = [
      '.jira-panel{display:flex;flex:1 1 auto;flex-direction:column;box-sizing:border-box;min-height:0;height:100%;color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px}',
      '.jira-panel *{box-sizing:border-box}',
      '.jira-header{display:flex;flex:none;align-items:center;gap:6px;padding:8px 10px;border-bottom:0.5px solid var(--dsw-alias-border-l1)}',
      '.jira-header-text{display:flex;flex:1;flex-direction:column;min-width:0}',
      '.jira-header-title{overflow:hidden;font-size:13px;line-height:18px;font-weight:500;text-overflow:ellipsis;white-space:nowrap}',
      '.jira-header-sub{overflow:hidden;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);text-overflow:ellipsis;white-space:nowrap}',
      '.jira-icon-button{display:inline-flex;flex:none;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:0;border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}',
      '@media (hover:hover){.jira-icon-button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}}',
      '.jira-icon-button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}',
      '.jira-icon-button:disabled{color:var(--dsw-alias-label-tertiary);cursor:default}',
      '.jira-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;padding:10px 12px 18px}',
      '.jira-loading{display:flex;align-items:center;gap:8px;padding:16px 4px;color:var(--dsw-alias-label-tertiary);font-size:12px}',
      '.jira-spinner{display:inline-block;flex:none;width:14px;height:14px;box-sizing:border-box;border:2px solid var(--dsw-alias-border-l2);border-top-color:var(--dsw-alias-brand-primary);border-radius:50%;animation:jira-spin .9s linear infinite}',
      '@keyframes jira-spin{to{transform:rotate(360deg)}}',
      '@media (prefers-reduced-motion:reduce){.jira-spinner{animation:none}}',
      '.jira-form{display:flex;flex-direction:column;gap:12px}',
      '.jira-form-title{font-size:14px;line-height:20px;font-weight:500}',
      '.jira-label{display:flex;flex-direction:column;gap:5px;font-size:12px;color:var(--dsw-alias-label-secondary)}',
      '.jira-hint{margin:0;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}',
      '.jira-input,.jira-textarea,.jira-select{width:100%;padding:6px 8px;border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;outline:none}',
      '.jira-input:focus,.jira-textarea:focus,.jira-select:focus{border-color:var(--dsw-alias-brand-primary)}',
      '.jira-input::placeholder,.jira-textarea::placeholder{color:var(--dsw-alias-label-tertiary)}',
      '.jira-textarea{min-height:64px;resize:vertical;line-height:19px}',
      '.jira-select{appearance:auto;height:30px;padding:0 6px}',
      '.jira-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px}',
      '.jira-button{display:inline-flex;align-items:center;justify-content:center;height:30px;padding:0 12px;border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;white-space:nowrap;cursor:pointer}',
      '@media (hover:hover){.jira-button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}}',
      '.jira-button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}',
      '.jira-button:disabled{color:var(--dsw-alias-label-tertiary);cursor:default}',
      '.jira-button-primary{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}',
      '.jira-notice{display:flex;flex-direction:column;gap:6px;margin:0 0 12px;padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1)}',
      '.jira-notice-error{border-color:var(--dsw-alias-state-error-primary)}',
      '.jira-notice-title{font-size:12px;line-height:18px;font-weight:500;color:var(--dsw-alias-state-error-primary)}',
      '.jira-notice-text{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;white-space:pre-wrap}',
      '.jira-success{margin:10px 0 0;font-size:12px;line-height:18px;color:var(--dsw-alias-state-success-primary)}',
      '.jira-empty{padding:28px 8px;color:var(--dsw-alias-label-tertiary);font-size:12px;text-align:center}',
      '.jira-filter{display:flex;flex-direction:column;gap:8px;margin-bottom:10px}',
      '.jira-filter-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.jira-filters{display:flex;flex-direction:column;gap:8px;margin-bottom:10px}',
      '.jira-filter-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:8px;align-items:end}',
      '.jira-field-wide{grid-column:1/-1}',
      '.jira-control{box-sizing:border-box;height:28px;width:100%;margin:0;padding:0 8px;border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:26px}',
      '.jira-control:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}',
      '.jira-ms{position:relative;display:flex}',
      '.jira-ms-button{display:flex;align-items:center;justify-content:space-between;gap:6px;height:28px;padding:0 8px;border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;text-align:left;cursor:pointer}',
      '@media (hover:hover){.jira-ms-button:hover{background:var(--dsw-alias-interactive-bg-hover)}}',
      '.jira-control-value{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.jira-control-caret{flex:none;color:var(--dsw-alias-label-tertiary);font-size:9px;line-height:1}',
      '.jira-ms-pop{position:absolute;top:calc(100% + 4px);left:0;z-index:30;display:flex;flex-direction:column;gap:4px;min-width:180px;max-height:260px;padding:8px;border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1);box-shadow:0 6px 20px rgba(0,0,0,.18)}',
      '.jira-ms-options{display:flex;flex-direction:column;gap:2px;overflow:auto;min-height:24px}',
      '.jira-ms-option{display:flex;align-items:center;gap:6px;font-size:12px;line-height:18px;cursor:pointer;white-space:nowrap}',
      '.jira-ms-actions{display:flex;justify-content:space-between;gap:6px;padding-top:4px;border-top:0.5px solid var(--dsw-alias-border-l1)}',
      '.jira-button-small{height:24px;padding:0 8px;font-size:12px}',
      '.jira-link-button{display:inline-flex;align-items:center;text-decoration:none}',
      '.jira-button-quiet{border-color:transparent;color:var(--dsw-alias-label-secondary)}',
      '.jira-filter-actions{display:flex;align-items:center;gap:6px;margin-top:2px}',
      '.jira-list{display:flex;flex-direction:column;gap:2px;margin:0;padding:0;list-style:none}',
      '.jira-row{display:flex;flex-direction:column;gap:4px;width:100%;padding:8px;border:0;border-radius:var(--dsw-radius-lg);background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}',
      '@media (hover:hover){.jira-row:hover{background:var(--dsw-alias-interactive-bg-hover)}}',
      '.jira-row:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}',
      '.jira-row-top{display:flex;align-items:baseline;gap:6px;min-width:0}',
      '.jira-row-key{flex:none;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}',
      '.jira-row-title{flex:1;min-width:0;overflow:hidden;font-size:13px;line-height:20px;text-overflow:ellipsis;white-space:nowrap}',
      '.jira-row-meta{display:flex;align-items:center;gap:8px;min-width:0;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}',
      '.jira-row-time{flex:none;margin-left:auto;white-space:nowrap}',
      '.jira-chip{display:inline-flex;align-items:center;gap:4px;flex:0 1 auto;min-width:0;max-width:100%;padding:0 6px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary);white-space:nowrap}',
      '.jira-chip-text{overflow:hidden;text-overflow:ellipsis}',
      '.jira-dot{flex:none;width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-idle-primary)}',
      ".jira-dot[data-category='new']{background:var(--dsw-alias-state-idle-primary)}",
      ".jira-dot[data-category='indeterminate']{background:var(--dsw-alias-state-warn-primary)}",
      ".jira-dot[data-category='done']{background:var(--dsw-alias-state-success-primary)}",
      '.jira-priority{flex:none;overflow:hidden;max-width:45%;text-overflow:ellipsis;white-space:nowrap}',
      '.jira-priority-none{color:var(--dsw-alias-label-tertiary)}',
      '.jira-more{display:flex;flex-wrap:wrap;align-items:center;gap:8px;justify-content:space-between;margin-top:10px}',
      '.jira-detail-head{display:flex;align-items:flex-start;gap:8px;margin-bottom:6px}',
      '.jira-detail-heading{min-width:0}',
      '.jira-detail-key{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}',
      '.jira-detail-title{font-size:14px;line-height:20px;font-weight:500;overflow-wrap:anywhere}',
      '.jira-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 12px;margin:10px 0;padding:10px;border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1)}',
      '.jira-field{display:flex;flex-direction:column;gap:1px;min-width:0}',
      '.jira-status-edit{display:flex;align-items:center;gap:6px;min-width:0}',
      '.jira-status-select{flex:0 1 auto;width:auto;max-width:200px;height:26px;min-width:0}',
      '.jira-status-confirm{flex:none;display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;padding:0;border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-state-success-primary);font:inherit;font-size:14px;line-height:1;cursor:pointer}',
      '@media (hover:hover){.jira-status-confirm:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}}',
      '.jira-status-confirm:disabled{color:var(--dsw-alias-label-tertiary);cursor:default}',
      '.jira-field-label{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}',
      '.jira-field-value{font-size:12px;line-height:18px;overflow-wrap:anywhere}',
      '.jira-section{margin-top:14px}',
      '.jira-section>h3{margin:0 0 6px;font-size:12px;line-height:18px;font-weight:500;color:var(--dsw-alias-label-secondary)}',
      '.jira-prose{margin:0;font-size:12px;line-height:19px;white-space:pre-wrap;overflow-wrap:anywhere}',
      '.jira-rich{white-space:normal}',
      '.jira-rich p{margin:0 0 8px}',
      '.jira-rich p:last-child{margin-bottom:0}',
      '.jira-rich ul,.jira-rich ol{margin:0 0 8px;padding-left:20px}',
      '.jira-rich blockquote{margin:0 0 8px;padding-left:10px;border-left:2px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary)}',
      '.jira-rich code{font-family:monospace;padding:0 3px;border-radius:3px;background:var(--dsw-alias-bg-layer-2)}',
      '.jira-rich pre{overflow:auto;padding:8px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-2)}',
      '.jira-rich table{border-collapse:collapse;margin:0 0 8px}',
      '.jira-rich th,.jira-rich td{padding:4px 6px;border:0.5px solid var(--dsw-alias-border-l2);font-size:12px}',
      '.jira-attachments{display:flex;flex-direction:column;gap:8px}',
      '.jira-detail-actions{position:relative;margin-left:auto;display:flex;gap:6px}',
      '.jira-menu{position:absolute;right:0;top:calc(100% + 4px);z-index:30;display:flex;flex-direction:column;min-width:160px;padding:4px;border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1);box-shadow:0 6px 20px rgba(0,0,0,.18)}',
      '.jira-menu-item{padding:6px 8px;border:0;border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;text-align:left;cursor:pointer;white-space:nowrap}',
      '@media (hover:hover){.jira-menu-item:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}}',
      '.jira-menu-item:disabled{color:var(--dsw-alias-label-tertiary);cursor:default}',
      '.jira-attachment{display:flex;flex-wrap:wrap;align-items:center;gap:6px}',
      '.jira-attachment-preview{display:block;max-width:100%}',
      '.jira-attachment-preview img{display:block;max-width:100%;max-height:180px;border-radius:var(--dsw-radius-md)}',
      '.jira-attachment-link{color:var(--dsw-alias-brand-primary);font-size:12px;overflow-wrap:anywhere}',
      '.jira-attachment-size{font-size:11px;color:var(--dsw-alias-label-tertiary)}',
      '.jira-comment{padding:8px 0;border-top:0.5px solid var(--dsw-alias-border-l1)}',
      '.jira-comment:first-child{border-top:0}',
      '.jira-comment-meta{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:2px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}',
      '.jira-comment-author{color:var(--dsw-alias-label-secondary)}',
      '.jira-composer{display:flex;flex-direction:column;gap:6px;margin-top:8px}',
      '.jira-transition{display:flex;flex-direction:column;gap:8px}',
      '.jira-chip-glyph{flex:none;color:var(--dsw-alias-label-tertiary)}',
      '.jira-header-button{display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 6px;border:0;border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;cursor:pointer}',
      '@media (hover:hover){.jira-header-button:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}}',
      '.jira-header-button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}',
      '@media (max-width:420px){.jira-fields{grid-template-columns:minmax(0,1fr)}}',
    ].join('\n')

    return {
      inject: ['slots', 'locale', 'sidebarRightTabs', 'sidebarRight', 'sessions', 'uiWorkspace'],
      apply(ctx) {
        try {
          ctx.effect(() => ctx.locale.register(NS, DICTIONARIES), 'dsh-my-jira: dictionaries')
        } catch (error) {
          console.warn('dsh-my-jira: locale registration failed', error)
        }

        ctx.effect(() => {
          const style = document.createElement('style')
          style.dataset.plugin = 'dsh-my-jira'
          style.textContent = CSS
          document.head.appendChild(style)
          return () => { style.remove() }
        }, 'dsh-my-jira: styles')

        /**
         * Read one label in the current language.
         * @param {string} key dictionary key.
         * @param {Record<string, unknown>} [params] placeholder values.
         * @returns {string} the label.
         */
        function translate(key, params) {
          try {
            const value = ctx.locale.bind(NS)(key, params)
            return typeof value === 'string' && value !== '' ? value : fill(DICTIONARIES.zh[key] ?? key, params)
          } catch {
            return fill(DICTIONARIES.zh[key] ?? key, params)
          }
        }

        ctx.effect(() => ctx.sidebarRightTabs.register({
          id: PACKAGE_NAME,
          kind: TAB_KIND,
          keepMounted: true,
          title: () => translate('chipTitle'),
          guide: [{
            id: 'panel',
            order: 40,
            title: () => translate('title'),
            description: () => translate('guide.description'),
            icon: JiraGlyph,
          }],
        }), 'dsh-my-jira: tab type')

        ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab',
          key: PACKAGE_NAME,
          locale: NS,
        }, createJiraPanel(ctx))), 'dsh-my-jira: tab body')

        ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab.title',
          key: PACKAGE_NAME,
          locale: NS,
        }, createJiraPanelTitle())), 'dsh-my-jira: tab title')

        // Quick entry from the Session header's utility row, like the GitLab
        // panel's branch chip: one click opens this plugin's tab for the
        // Session on screen.
        ctx.effect(() => ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
          name: 'conversation.session.header.utilities',
          id: 'jira-panel',
          // Far left of the utility row, ahead of change-request and sharing chips
          // that can grow wide; the row is right-aligned and clips at the edge.
          order: -100,
          locale: NS,
        }, function JiraHeaderAction() {
          return h('button', {
            type: 'button',
            className: 'jira-header-button',
            title: translate('title'),
            onClick: () => {
              try {
                if (typeof ctx.sidebarRight?.openTab === 'function') ctx.sidebarRight.openTab(TAB_KIND)
              } catch (error) {
                console.warn('dsh-my-jira: opening the panel from the header failed', error)
              }
            },
          },
            h(JiraGlyph, { size: 14, className: 'jira-chip-glyph' }),
            h('span', null, translate('chipTitle')),
          )
        })), 'dsh-my-jira: header quick entry')

        // Teardown: stop this plugin's tab occurrences and leave every other tab
        // alone. A saved layout for a Session this window never adopted has no
        // store to close into; `closeIn` is a no-op there, as the Sidebar's own
        // supported cleanup allows.
        ctx.effect(() => () => {
          if (typeof ctx.get !== 'function') return
          const sidebar = ctx.get('sidebarRight')
          if (sidebar === undefined || sidebar === null) return
          let open = []
          try {
            open = sidebar.openTabs?.getSnapshot?.() ?? []
          } catch (error) {
            console.warn('dsh-my-jira: reading open tabs failed', error)
            return
          }
          for (const occurrence of open) {
            if (occurrence?.kind !== TAB_KIND) continue
            try {
              sidebar.closeIn(occurrence.sessionId, occurrence.tabId)
            } catch (error) {
              console.warn('dsh-my-jira: closing its tab failed', error)
            }
          }
        }, 'dsh-my-jira: close own tabs')
      },
    }
  },
})
