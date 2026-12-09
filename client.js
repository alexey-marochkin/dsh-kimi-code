window.__ModuleLoader__.load({ id: '@devos-dsh/dsh-kimi-code', factory: require => {
  const React = require('react');
  const { createPortal } = require('react-dom');
  const h = React.createElement;
  const provider = 'kimi-code-subscription';
  const consoleUrl = 'https://www.kimi.ai/code/console';
  const limitsUrl = 'https://www.kimi.com/code/docs/en/kimi-code/membership.html';
  const extraUrl = 'https://www.kimi.com/membership/subscription?tab=quota';
  const en = {
    intro: 'Use a subscription API key from Kimi Code Console, not a Kimi Open Platform key.',
    key: 'Kimi Code API key', region: 'Key region', global: 'Global', cn: 'Mainland China', tier: 'Subscription tier',
    access: 'Choose your actual tier. Andante (legacy): kimi-for-coding only. Plus / Moderato: K3 and K3.1 Pro up to 256K context. Pro / Allegretto and above: also HighSpeed and up to 1M context on supported models. Kimi enforces access.',
    loading: 'Loading…', connect: 'Connect', connecting: 'Checking the subscription…', disconnect: 'Disconnect', refresh: 'Refresh models', retry: 'Retry', next: 'Close the editor and choose a Kimi model in a new chat.', forget: 'Forget saved key',
    connected: 'Connected. Available models: {count}.', disconnected: 'Subscription not connected.', badge: 'Connected',
    apply: 'Apply', verified: 'Key verified. Models found: {count}. Select Apply to save the connection.',
    DRAFT_EXPIRED: 'Key verification expired. Enter the key and connect again.',
    saved: 'The saved API key is not displayed.', reference: 'Model list: reference catalog.', server: 'Model list: Kimi server.',
    limits: 'Kimi Code limits', refreshQuota: 'Refresh limits', noQuota: 'Kimi did not return any quota windows.',
    quotaReason: 'Usage counts toward shared subscription limits: a rolling 5-hour window, a weekly window on legacy plans, and a monthly quota.',
    extra: 'If enabled in Kimi, paid Extra Usage may be charged after your subscription quota runs out. This plugin does not enable or buy it.',
    learn: 'Subscription limits', extraLink: 'Manage Extra Usage', remaining: '{label}: {percent}', reset: 'Resets: {date}',
    '5h': '5 hours', '7d': '7 days', month: 'Monthly', 'month-code': 'Monthly coding quota',
    INVALID_KEY: 'Enter a valid Kimi Code API key.', INVALID_PLAN: 'Check the key region and subscription tier.',
    NO_MODELS: 'Kimi did not return models for this subscription.', INVALID_CATALOG: 'Kimi returned an invalid model catalog.',
    NETWORK_ERROR: 'Could not reach Kimi.', NOT_CONNECTED: 'Connect the subscription in model settings first.',
    BUSY: 'Another Kimi Code operation is in progress. Try again shortly.', QUOTA_UNAVAILABLE: 'Quota is unavailable here. Check Kimi Code Console.',
    KIMI_HTTP_401: 'Kimi rejected the key. Check the key and its region in Kimi Code Console.',
    KIMI_HTTP_402: 'Kimi requires payment. Check the subscription and Extra Usage in Kimi.',
    KIMI_HTTP_403: 'Kimi denied access. Check the key and subscription tier.',
    KIMI_HTTP_429: 'Kimi returned a rate or usage limit. Check Kimi Code Console.',
    REQUEST_FAILED: 'The operation failed. Try again.'
  };
  const ru = {
    intro: 'Используйте ключ подписки из Kimi Code Console, а не ключ Kimi Open Platform.',
    key: 'API-ключ Kimi Code', region: 'Регион ключа', global: 'Международный', cn: 'Материковый Китай', tier: 'Тариф подписки',
    access: 'Выберите свой тариф. Andante (старый): только kimi-for-coding. Plus / Moderato: K3 и K3.1 Pro с контекстом до 256 тыс. токенов. Pro / Allegretto и выше: также HighSpeed и до 1 млн токенов у поддерживаемых моделей. Доступ проверяет Kimi.',
    loading: 'Загрузка…', connect: 'Подключить', connecting: 'Проверяем подписку…', disconnect: 'Отключить', refresh: 'Обновить модели', retry: 'Повторить', next: 'Закройте редактор и выберите модель Kimi в новом чате.', forget: 'Удалить сохранённый ключ',
    connected: 'Подключено. Доступных моделей: {count}.', disconnected: 'Подписка не подключена.', badge: 'Подключено',
    apply: 'Применить', verified: 'Ключ проверен. Найдено моделей: {count}. Нажмите «Применить», чтобы сохранить подключение.',
    DRAFT_EXPIRED: 'Срок проверки истёк. Введите ключ и подключитесь снова.',
    saved: 'Сохранённый API-ключ не отображается.', reference: 'Список моделей: справочный каталог.', server: 'Список моделей: сервер Kimi.',
    limits: 'Лимиты Kimi Code', refreshQuota: 'Обновить лимиты', noQuota: 'Kimi не вернул данные ни по одному лимиту.',
    quotaReason: 'Запросы расходуют общую квоту подписки: скользящий 5-часовой лимит, недельный лимит на старых тарифах и месячную квоту.',
    extra: 'Если в Kimi включена платная опция Extra Usage, после исчерпания квоты подписки возможны списания. Плагин не включает и не покупает Extra Usage.',
    learn: 'Лимиты подписки', extraLink: 'Управление Extra Usage', remaining: '{label}: {percent}', reset: 'Сброс: {date}',
    '5h': '5 часов', '7d': '7 дней', month: 'Месяц', 'month-code': 'Месячная квота на кодинг',
    INVALID_KEY: 'Введите действительный API-ключ Kimi Code.', INVALID_PLAN: 'Проверьте регион ключа и тариф подписки.',
    NO_MODELS: 'Kimi не вернул модели для этой подписки.', INVALID_CATALOG: 'Kimi вернул некорректный каталог моделей.',
    NETWORK_ERROR: 'Не удалось связаться с Kimi.', NOT_CONNECTED: 'Сначала подключите подписку в настройках моделей.',
    BUSY: 'Другая операция Kimi Code ещё выполняется. Повторите чуть позже.', QUOTA_UNAVAILABLE: 'Здесь квота недоступна. Проверьте её в Kimi Code Console.',
    KIMI_HTTP_401: 'Kimi отклонил ключ. Проверьте ключ и его регион в Kimi Code Console.',
    KIMI_HTTP_402: 'Kimi требует оплату. Проверьте подписку и Extra Usage в Kimi.',
    KIMI_HTTP_403: 'Kimi отказал в доступе. Проверьте ключ и тариф подписки.',
    KIMI_HTTP_429: 'Достигнут лимит частоты запросов или использования Kimi. Проверьте Kimi Code Console.',
    REQUEST_FAILED: 'Не удалось выполнить операцию. Повторите попытку.'
  };
  const errorCodes = new Set(Object.keys(en).filter(key => /^[A-Z][A-Z_\d]+$/.test(key)));

  // Отправляет запрос через штатный транспорт DSH; произвольный текст ошибки не отражается в UI.
  async function send(action, body, signal) {
    const transport = globalThis.__DSH_TRANSPORT__?.fetch ?? globalThis.fetch.bind(globalThis);
    const response = await transport(`api/${provider}/${action}`, {
      method: action === 'status' || action === 'quota' ? 'GET' : 'POST',
      ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
      signal
    });
    const result = await response.json();
    if (!response.ok || typeof result?.error === 'string') {
      throw new Error(errorCodes.has(result?.error) ? result.error : 'REQUEST_FAILED');
    }
    return result;
  }

  // Оставляет только известный безопасный код ошибки; секреты не попадают в разметку.
  function errorCode(error) {
    return errorCodes.has(error?.message) ? error.message : 'REQUEST_FAILED';
  }

  // Отображает внешнюю ссылку без доступа нового окна к исходной странице.
  function link(href, label) {
    return h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, label);
  }

  // Загружает квоту один раз при открытии и по нажатию «Обновить»; таймеров нет.
  function useQuota(enabled) {
    const [revision, setRevision] = React.useState(0);
    const [quota, setQuota] = React.useState({ loading: false });
    React.useEffect(() => {
      if (!enabled) return;
      const abort = new AbortController();
      setQuota(previous => ({ ...previous, error: undefined, loading: true }));
      send('quota', undefined, abort.signal).then(result => {
        if (!abort.signal.aborted) setQuota({ windows: Array.isArray(result?.windows) ? result.windows : [] });
      }, error => {
        if (!abort.signal.aborted) setQuota({ error: errorCode(error) });
      });
      return () => abort.abort();
    }, [enabled, revision]);
    return [quota, () => setRevision(value => value + 1)];
  }

  // Показывает только известные окна квоты и локализует проценты и время сброса.
  function Quota({ t, language, quota, reload }) {
    const percent = new Intl.NumberFormat(language, { style: 'percent', maximumFractionDigits: 1 });
    const rows = (quota.windows ?? []).filter(item => ['5h', '7d', 'month', 'month-code'].includes(item.label)
      && Number.isFinite(item.remainingPercent) && item.remainingPercent >= 0 && item.remainingPercent <= 100);
    return h('div', { className: 'dsh-kimi-quota' },
      quota.loading && h('p', { role: 'status' }, t('loading')),
      quota.error && h('p', { role: 'alert' }, t(quota.error)),
      quota.windows && !rows.length && h('p', { role: 'status' }, t('noQuota')),
      ...rows.map(item => {
        const date = item.resetAt == null ? null : new Date(item.resetAt);
        const caption = t('remaining', { label: t(item.label), percent: percent.format(item.remainingPercent / 100) });
        return h('div', { key: item.label },
          h('span', null, caption),
          h('progress', { value: item.remainingPercent, max: 100, 'aria-label': caption }),
          date && Number.isFinite(date.getTime()) && h('small', null, t('reset', {
            date: date.toLocaleString(language, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' })
          })));
      }),
      h('button', { type: 'button', onClick: reload, disabled: quota.loading }, t('refreshQuota')));
  }

  // Не сохраняет черновик ключа при закрытии редактора; его состояние определяется CSS слота.
  function EditorSlot({ t, locale, configured, provider: row }) {
    const root = React.useRef(null);
    const [open, setOpen] = React.useState(false);
    const [footer, setFooter] = React.useState(null);
    const [identity, setIdentity] = React.useState(null);
    React.useLayoutEffect(() => {
      const element = root.current;
      const card = element?.closest('.jrmgQW_rowCard, .jrmgQW_addPanel, .jrmgQW_setupCard');
      if (!element || !card) return;
      // Слот расположен вне заголовка и подвала; используем их контейнеры только в карточке Kimi.
      function update() {
        setOpen(element.getClientRects().length > 0);
        setFooter(card.querySelector(':scope > .jrmgQW_editor > .jrmgQW_editorActions'));
        setIdentity(card.matches('.jrmgQW_rowCard') ? card.querySelector('.jrmgQW_rowIdentity') : null);
      }
      const resize = new ResizeObserver(update);
      const mutation = new MutationObserver(update);
      resize.observe(element);
      mutation.observe(card, { childList: true, subtree: true });
      update();
      return () => { resize.disconnect(); mutation.disconnect(); };
    }, [row?.provider]);
    if (row?.provider !== provider) return null;
    return h(React.Fragment, null,
      identity && createPortal(h(ConnectionBadge, { t, configured }), identity),
      h('section', { ref: root, className: 'dsh-kimi-editor', 'aria-label': 'Kimi Code' }, open && h(Editor, { t, locale, footer })));
  }

  // Показывает подтверждённое сохранённое подключение даже при закрытом редакторе.
  function ConnectionBadge({ t, configured }) {
    const [connected, setConnected] = React.useState(false);
    React.useEffect(() => {
      const abort = new AbortController();
      async function update() {
        try {
          const status = await send('status', undefined, abort.signal);
          if (!abort.signal.aborted) setConnected(status.connected === true);
        } catch { if (!abort.signal.aborted) setConnected(false); }
      }
      if (configured) void update();
      window.addEventListener('dsh-kimi-connection', update);
      return () => { abort.abort(); window.removeEventListener('dsh-kimi-connection', update); };
    }, [configured]);
    return configured && connected ? h('span', { className: 'dsh-kimi-connected', role: 'status' }, t('badge')) : null;
  }

  // Управляет подпиской в штатном редакторе; ключ очищается сразу после отправки.
  function Editor({ t, locale, footer }) {
    const [status, setStatus] = React.useState(null);
    const [error, setError] = React.useState(null);
    const [busy, setBusy] = React.useState(true);
    const [actionInFlight, setActionInFlight] = React.useState('status');
    const [justConnected, setJustConnected] = React.useState(false);
    const [draft, setDraft] = React.useState(null);
    const pending = React.useRef(null);
    const operation = React.useRef(null);
    const keyInput = React.useRef(null);
    const [region, setRegion] = React.useState('global');
    const [tier, setTier] = React.useState('plus');
    const [quota, reloadQuota] = useQuota(status?.connected === true);

    // Выполняет одно действие одновременно и отменяет ожидание при закрытии редактора.
    async function act(action, body) {
      if (operation.current) return;
      const abort = new AbortController();
      operation.current = abort;
      setBusy(true);
      setActionInFlight(action);
      setError(null);
      try {
        const next = await send(action, body, abort.signal);
        if (abort.signal.aborted) return;
        setStatus(next);
        if (action === 'connect') {
          pending.current = next.draftId;
          setDraft({ id: next.draftId, count: next.draftModelCount });
        }
        if (action === 'apply' || action === 'disconnect') {
          pending.current = null;
          setDraft(null);
          setJustConnected(action === 'apply');
          window.dispatchEvent(new Event('dsh-kimi-connection'));
        }
        if (action === 'refresh') reloadQuota();
      } catch (failure) {
        if (!abort.signal.aborted) {
          const code = errorCode(failure);
          if (code === 'DRAFT_EXPIRED') { pending.current = null; setDraft(null); }
          setError(code);
        }
      } finally {
        if (operation.current === abort) {
          operation.current = null;
          setBusy(false);
        }
      }
    }

    React.useEffect(() => {
      void act('status');
      return () => {
        operation.current?.abort();
        operation.current = null;
        if (pending.current) void send('cancel', { draftId: pending.current }).catch(() => {});
      };
    }, []);

    // Читает одноразовый пароль из поля только при явной отправке формы.
    function connect(event) {
      event.preventDefault();
      if (operation.current) return;
      const apiKey = keyInput.current.value.trim();
      if (!apiKey) { setError('INVALID_KEY'); return; }
      keyInput.current.value = '';
      void act('connect', { apiKey, region, tier });
    }

    const language = locale.getLocale().active === 'ru' ? 'ru' : 'en';
    return h('div', { 'aria-busy': busy },
      h('strong', null, 'Kimi Code'),
      h('p', null, t('intro'), ' ', link(consoleUrl, 'Kimi Code Console')),
      h('p', { role: 'status' }, busy ? t(actionInFlight === 'connect' ? 'connecting' : 'loading') : status ? (status.connected ? t('connected', { count: status.modelCount }) : t('disconnected')) : null),
      justConnected && status?.connected && h('p', null, t('next')),
      draft && h('p', { role: 'status' }, t('verified', { count: draft.count })),
      status?.hasCredential && !status.connected && h('button', { type: 'button', disabled: busy, onClick: () => act('disconnect') }, t('forget')),
      error && h('p', { role: 'alert' }, t(error)),
      !status && error && h('button', { type: 'button', onClick: () => act('status'), disabled: busy }, t('retry')),
      status && (status.connected
        ? h(React.Fragment, null,
          h('p', null, t('saved'), status.catalogSource === 'server' ? ` ${t('server')}` : status.catalogSource === 'reference' ? ` ${t('reference')}` : ''),
          h('div', { className: 'dsh-kimi-actions' },
            h('button', { type: 'button', onClick: () => act('refresh'), disabled: busy }, t('refresh')),
            h('button', { type: 'button', onClick: () => act('disconnect'), disabled: busy }, t('disconnect'))),
          h('strong', null, t('limits')),
          h(Quota, { t, language, quota, reload: reloadQuota }))
        : !draft && h('form', { onSubmit: connect },
          h('label', null, t('key'), h('input', { ref: keyInput, type: 'password', autoComplete: 'new-password', spellCheck: false, required: true, disabled: busy })),
          h('div', { className: 'dsh-kimi-actions' },
            h('label', null, t('region'), h('select', { value: region, disabled: busy, onChange: event => setRegion(event.target.value) },
              h('option', { value: 'global' }, t('global')), h('option', { value: 'cn' }, t('cn')))),
            h('label', null, t('tier'), h('select', { value: tier, disabled: busy, onChange: event => setTier(event.target.value) },
              h('option', { value: 'andante' }, 'Andante'), h('option', { value: 'plus' }, 'Plus / Moderato'), h('option', { value: 'pro' }, 'Pro / Allegretto')))),
          h('p', null, t('access')),
          h('button', { type: 'submit', className: 'dsh-kimi-connect', disabled: busy }, t('connect')))),
      h('p', null, t('quotaReason'), ' ', link(limitsUrl, t('learn'))),
      h('p', null, t('extra'), ' ', link(extraUrl, t('extraLink'))),
      footer && createPortal(h('button', { type: 'button', className: 'jrmgQW_primaryButton dsh-kimi-apply', disabled: busy || !draft,
        onClick: () => act('apply', { draftId: draft.id }) }, t('apply')), footer));
  }

  // Показывает остаток под полем сообщения, а по нажатию — все окна и время сброса.
  function DockQuota({ t, locale }) {
    const [open, setOpen] = React.useState(false);
    const [quota, reload] = useQuota(true);
    React.useEffect(() => {
      const timer = setInterval(() => { if (!document.hidden) reload(); }, 60000);
      return () => clearInterval(timer);
    }, []);
    const language = locale.getLocale().active === 'ru' ? 'ru' : 'en';
    const labels = language === 'ru' ? { '5h': '5ч', '7d': '7д', month: 'М', 'month-code': 'МК' } : { '5h': '5h', '7d': '7d', month: 'M', 'month-code': 'MC' };
    const formatter = new Intl.NumberFormat(language, { maximumFractionDigits: 0 });
    const windows = Object.keys(labels).flatMap(label => {
      const item = quota.windows?.find(window => window.label === label);
      if (!item || !Number.isFinite(item.remainingPercent) || item.remainingPercent < 0 || item.remainingPercent > 100) return [];
      return [{ ...item, percent: `${formatter.format(item.remainingPercent)}%` }];
    });
    const caption = windows.length ? windows.map(item => t('remaining', { label: t(item.label), percent: item.percent })).join(', ') : quota.loading ? t('loading') : '—';
    return h('details', { className: 'dsh-kimi-dock', onToggle: event => setOpen(event.currentTarget.open) },
      h('summary', { title: `${t('limits')}: ${caption}`, 'aria-label': `${t('limits')}: ${caption}` },
        'Kimi ·',
        windows.length ? windows.map((item, index) => h('span', { className: 'dsh-kimi-window', key: item.label },
          h('span', { className: 'dsh-kimi-gauge', 'aria-hidden': true,
            style: { '--dsh-kimi-fill': `${item.remainingPercent}%`, '--dsh-kimi-color': item.remainingPercent < 20 ? 'var(--dsw-alias-state-error-primary)' : item.remainingPercent < 30 ? 'var(--dsw-alias-state-warning-primary)' : 'var(--dsw-alias-state-success-primary)' } }),
          `${labels[item.label]}:${item.percent}${index < windows.length - 1 ? ',' : ''}`)) : caption),
      open && h('div', { className: 'dsh-kimi-popup' },
        h('strong', null, t('limits')),
        h(Quota, { t, language, quota, reload }),
        link(consoleUrl, 'Kimi Code Console')));
  }

  // Слот композера виден только рядом с выбранной моделью этого провайдера.
  function Dock({ directory, ...props }) {
    const active = React.useSyncExternalStore(callback => directory.subscribe(callback),
      () => directory.getSnapshot().current?.provider === provider);
    return active ? h(DockQuota, props) : null;
  }

  // Встраивает элементы через штатные слоты. CSS rc.3 связывает слот карточки с открытым редактором.
  function apply(ctx) {
    ctx.effect(() => ctx.locale.register(provider, { en, ru, zh: en }));
    ctx.effect(() => {
      const style = document.createElement('style');
      style.textContent = `
        .jrmgQW_rowCard:not(:has(> .jrmgQW_editor)) .dsh-kimi-editor { display: none; }
        :is(.jrmgQW_rowCard,.jrmgQW_addPanel,.jrmgQW_setupCard):has(.dsh-kimi-editor) > .jrmgQW_editor { order: 2; }
        :is(.jrmgQW_rowCard,.jrmgQW_addPanel,.jrmgQW_setupCard):has(.dsh-kimi-editor) > .jrmgQW_editor > :not(.jrmgQW_editorActions),
        :is(.jrmgQW_rowCard,.jrmgQW_addPanel,.jrmgQW_setupCard):has(.dsh-kimi-editor) > .jrmgQW_editor > .jrmgQW_editorActions > .jrmgQW_primaryButton:not(.dsh-kimi-apply) { display: none; }
        .dsh-kimi-connected { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--dsw-alias-state-success-primary); }
        .dsh-kimi-connected::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
        .dsh-kimi-editor p { margin: 8px 0; }
        .dsh-kimi-editor label { display: grid; gap: 4px; flex: 1; min-width: 0; }
        .dsh-kimi-actions { display: flex; gap: 8px; flex-wrap: wrap; margin: 8px 0; }
        .dsh-kimi-editor :is(input, select, button), .dsh-kimi-popup button { border: 1px solid var(--dsw-alias-border-l3); border-radius: 6px; padding: 6px 9px; color: inherit; background: var(--dsw-alias-bg-module-platform); font: inherit; }
        .dsh-kimi-editor input { box-sizing: border-box; width: 100%; }
        .dsh-kimi-editor button:not(:disabled), .dsh-kimi-popup button:not(:disabled), .dsh-kimi-dock summary { cursor: pointer; }
        .dsh-kimi-editor button:disabled, .dsh-kimi-popup button:disabled { opacity: 0.5; }
        .dsh-kimi-editor button.dsh-kimi-connect { background: var(--dsw-alias-button-primary-fill); color: var(--dsw-alias-label-primary-foreground); }
        .dsh-kimi-editor a, .dsh-kimi-popup a { color: var(--dsw-alias-label-link); }
        .dsh-kimi-quota { display: grid; gap: 8px; margin: 6px 0; justify-items: start; }
        .dsh-kimi-quota > div, .dsh-kimi-quota progress { width: 100%; }
        .dsh-kimi-quota progress { display: block; height: 8px; margin: 4px 0; accent-color: var(--dsw-alias-state-success-primary); }
        .dsh-kimi-dock { position: relative; color: var(--dsw-alias-label-secondary); font-size: 13px; }
        .dsh-kimi-dock summary { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 4px 6px; padding: 2px 6px; }
        .dsh-kimi-window { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
        .dsh-kimi-window .dsh-kimi-gauge { flex: none; }
        .dsh-kimi-gauge { width: 13px; height: 13px; border-radius: 50%; background: conic-gradient(var(--dsh-kimi-color) var(--dsh-kimi-fill), var(--dsw-alias-border-l3) 0); mask: radial-gradient(circle, transparent 48%, black 52%); }
        .dsh-kimi-popup { position: absolute; z-index: 5; bottom: calc(100% + 8px); right: 0; box-sizing: border-box; width: min(280px, 72vw); max-height: 60vh; overflow: auto; padding: 12px; border: 1px solid var(--dsw-alias-border-l3); border-radius: 10px; background: light-dark(#fff, #242429); background: rgb(from var(--dsw-alias-bg-module-platform, light-dark(#fff, #242429)) r g b / 1); color: var(--dsw-alias-label-primary); box-shadow: var(--dsw-elevation-prominent); }
      `;
      document.head.appendChild(style);
      return () => style.remove();
    });
    ctx.slots.inject('settings.models.provider-card', () => ctx.slots.register({
      name: 'settings.models.provider-card', id: provider, key: provider, locale: provider,
      inject: () => ({ locale: ctx.locale })
    }, EditorSlot));
    ctx.inject(['modelDirectories'], scope => scope.slots.inject('conversation.composer.dock', () => scope.slots.register({
      name: 'conversation.composer.dock', id: 'kimi-code-quota', order: 2, locale: provider,
      inject: sessionId => ({ directory: scope.modelDirectories.directoryFor(sessionId).store, locale: ctx.locale })
    }, Dock)));
  }
  return { apply, inject: ['slots', 'locale', 'connection'] };
} });
