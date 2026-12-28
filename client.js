window.__ModuleLoader__.load({
  id: '@local/deepseek-balance-indicator',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const NS = 'deepseekBalanceIndicator';
    const REFRESH_MS = 60000;
    const HOUR_MS = 60 * 60 * 1000;
    const HISTORY_RETENTION_MS = 2 * HOUR_MS;
    const HISTORY_MAX_SAMPLES = 300;
    const HISTORY_KEY = 'dsh.deepseek-balance.local-history.v1';

    const dictionaries = {
      en: {
        balance: 'Balance',
        loading: '…',
        unavailable: '—',
        toppedUp: 'Topped-up',
        bonus: 'Granted',
        lastHour: 'last hour',
        lastMinutes: 'last {minutes} min',
        spent: 'Spent',
        spentNote: 'Estimated from observed balance decreases; top-ups are not counted as spending.',
        refresh: 'Click to refresh',
        error: 'Could not load the balance',
      },
      ru: {
        balance: 'Баланс',
        loading: '…',
        unavailable: '—',
        toppedUp: 'Пополненный',
        bonus: 'Бонусный',
        lastHour: 'за час',
        lastMinutes: 'за {minutes} мин',
        spent: 'Потрачено',
        spentNote: 'Оценка по наблюдениям снижений баланса; пополнения не считаются расходом.',
        refresh: 'Нажмите, чтобы обновить',
        error: 'Не удалось получить баланс',
      },
      zh: {
        balance: '余额',
        loading: '…',
        unavailable: '—',
        toppedUp: '充值余额',
        bonus: '赠金余额',
        lastHour: '近 1 小时',
        lastMinutes: '近 {minutes} 分钟',
        spent: '已花费',
        spentNote: '按观测到的余额下降估算；充值不计入花费。',
        refresh: '点击刷新',
        error: '无法读取余额',
      },
    };

    function formatAmount(amount, currency, locale) {
      const number = Number(amount);
      const symbol = currency === 'CNY' ? '¥' : (currency === 'USD' ? '$' : currency);
      if (!Number.isFinite(number)) return `${currency} ${amount}`;
      if (number > 0 && number < 0.01) return `<${symbol}0.01`;
      try {
        return new Intl.NumberFormat(locale, {
          style: 'currency',
          currency,
          currencyDisplay: 'narrowSymbol',
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }).format(number);
      } catch (error) {
        return `${symbol}${number.toFixed(2)}`;
      }
    }

    function sumsByCurrency(wallets) {
      const sums = new Map();
      for (const wallet of wallets) {
        if (!wallet || typeof wallet.balance !== 'string' || typeof wallet.currency !== 'string') continue;
        const amount = Number(wallet.balance);
        if (!Number.isFinite(amount)) continue;
        sums.set(wallet.currency, (sums.get(wallet.currency) || 0) + amount);
      }
      return sums;
    }

    function formatSums(sums, locale) {
      return Array.from(sums, ([currency, amount]) => formatAmount(String(amount), currency, locale));
    }

    function sameTotals(left, right) {
      const leftKeys = Object.keys(left);
      const rightKeys = Object.keys(right);
      if (leftKeys.length !== rightKeys.length) return false;
      return leftKeys.every((currency) => left[currency] === right[currency]);
    }

    function readHistory() {
      try {
        const raw = window.localStorage.getItem(HISTORY_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        const samples = [];
        for (const item of parsed) {
          if (!item || !Number.isFinite(item.t) || !item.totals || typeof item.totals !== 'object') continue;
          const totals = {};
          for (const [currency, amount] of Object.entries(item.totals)) {
            if (typeof amount === 'number' && Number.isFinite(amount)) totals[currency] = amount;
          }
          if (Object.keys(totals).length > 0) samples.push({ t: item.t, totals });
        }
        return samples;
      } catch (error) {
        return [];
      }
    }

    function saveHistory(samples) {
      try {
        window.localStorage.setItem(HISTORY_KEY, JSON.stringify(samples));
      } catch (error) {
        // Local history is optional; the balance itself is still shown if storage is unavailable.
      }
    }

    function clearHistory() {
      try {
        window.localStorage.removeItem(HISTORY_KEY);
      } catch (error) {
        // Nothing to clear when storage is unavailable.
      }
    }

    /**
     * Add the current balance to the local rolling history and measure the
     * observed decrease over the last hour. Increases (top-ups) are ignored,
     * so spending remains positive after a balance increase.
     * @param {Map<string, number>} allSums - current total per currency.
     * @param {number} now - current epoch time in milliseconds.
     * @returns {{ sums: Map<string, number>, spanMs: number } | null} observed
     *   spending, or null until at least one minute of history exists.
     */
    function rememberAndMeasure(allSums, now) {
      const totals = {};
      for (const [currency, amount] of allSums) totals[currency] = amount;

      const samples = readHistory();
      const last = samples[samples.length - 1];
      if (!last || !sameTotals(last.totals, totals) || now - last.t >= 10000) {
        samples.push({ t: now, totals });
      }
      const kept = samples
        .filter((sample) => sample.t >= now - HISTORY_RETENTION_MS)
        .sort((left, right) => left.t - right.t)
        .slice(-HISTORY_MAX_SAMPLES);
      saveHistory(kept);

      const hourSamples = kept.filter((sample) => sample.t >= now - HOUR_MS);
      if (hourSamples.length < 2) return null;
      const spanMs = now - hourSamples[0].t;
      if (spanMs < 60000) return null;

      const spent = new Map();
      for (let index = 1; index < hourSamples.length; index += 1) {
        const before = hourSamples[index - 1].totals;
        const after = hourSamples[index].totals;
        for (const [currency, amount] of Object.entries(after)) {
          const previous = before[currency];
          if (typeof previous === 'number' && Number.isFinite(previous) && amount < previous) {
            spent.set(currency, (spent.get(currency) || 0) + (previous - amount));
          }
        }
      }
      for (const currency of Object.keys(totals)) {
        if (!spent.has(currency)) spent.set(currency, 0);
      }
      return { sums: spent, spanMs };
    }

    return {
      inject: ['slots', 'locale', 'accountUi', 'remote', 'remote:account'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, dictionaries), 'balance indicator: dictionaries');

        function BalanceIndicator({ t, useMobile, useMediaQuery }) {
          const mobile = useMobile();
          const narrow = useMediaQuery('(max-width: 900px)');
          const compact = mobile || narrow;
          const [snapshot, setSnapshot] = React.useState({ phase: 'hidden' });
          const [busy, setBusy] = React.useState(false);
          const sequence = React.useRef(0);

          const load = React.useCallback(async (manual) => {
            const id = ++sequence.current;
            const account = ctx.accountUi.getSnapshot();
            if (account?.view?.status !== 'credential-stored') {
              if (account?.view?.status === 'signed-out') clearHistory();
              if (id === sequence.current) {
                setSnapshot({ phase: 'hidden' });
                setBusy(false);
              }
              return;
            }
            if (manual) setBusy(true);
            setSnapshot((previous) => (previous.phase === 'ready' || previous.phase === 'loading'
              ? previous
              : { phase: 'loading' }));
            try {
              const metadata = ctx.accountUi.clientMetadata(ctx.locale.getSnapshot().active);
              const result = await ctx.remote.account.getBalance(metadata);
              if (id !== sequence.current) return;
              if (!result.ok) throw new Error('account balance request failed');
              const balance = result.value;
              if (balance === null) {
                setSnapshot({ phase: 'hidden' });
                return;
              }
              if (balance.status !== 'ready') {
                setSnapshot({ phase: 'error' });
                return;
              }
              const wallets = Array.isArray(balance.value) ? balance.value : [];
              const bonusWallets = Array.isArray(balance.bonusWallets) ? balance.bonusWallets : [];
              const allSums = sumsByCurrency(wallets);
              for (const [currency, amount] of sumsByCurrency(bonusWallets)) {
                allSums.set(currency, (allSums.get(currency) || 0) + amount);
              }
              let spent = null;
              try {
                spent = rememberAndMeasure(allSums, Date.now());
              } catch (error) {
                spent = null;
              }
              setSnapshot({
                phase: 'ready',
                wallets,
                bonusWallets,
                spent,
              });
            } catch (error) {
              if (id === sequence.current) setSnapshot({ phase: 'error' });
            } finally {
              if (id === sequence.current) setBusy(false);
            }
          }, []);

          React.useEffect(() => {
            let active = true;
            const tick = () => {
              if (active) void load(false);
            };
            tick();
            const timer = setInterval(tick, REFRESH_MS);
            const offChange = ctx.on('account-ui/change', tick);
            const offRefresh = ctx.on('account-ui/refresh', tick);
            const onVisibility = () => {
              if (document.visibilityState === 'visible') tick();
            };
            document.addEventListener('visibilitychange', onVisibility);
            return () => {
              active = false;
              sequence.current += 1;
              clearInterval(timer);
              document.removeEventListener('visibilitychange', onVisibility);
              if (typeof offChange === 'function') offChange();
              if (typeof offRefresh === 'function') offRefresh();
            };
          }, [load]);

          if (snapshot.phase === 'hidden') return null;

          const locale = ctx.locale.getSnapshot().active;
          let amountText = t('loading');
          let title = t('loading');
          let spentText = null;
          if (snapshot.phase === 'error') {
            amountText = t('unavailable');
            title = `${t('error')}\n${t('refresh')}`;
          } else if (snapshot.phase === 'ready') {
            const mainSums = sumsByCurrency(snapshot.wallets);
            const bonusSums = sumsByCurrency(snapshot.bonusWallets);
            const allSums = new Map(mainSums);
            for (const [currency, amount] of bonusSums) {
              allSums.set(currency, (allSums.get(currency) || 0) + amount);
            }
            const amounts = formatSums(allSums, locale);
            amountText = amounts.length > 0 ? amounts.join(' · ') : t('unavailable');
            const lines = [];
            if (mainSums.size > 0) {
              lines.push(`${t('toppedUp')}: ${formatSums(mainSums, locale).join(' · ')}`);
            }
            const positiveBonus = new Map(Array.from(bonusSums).filter(([, amount]) => amount > 0));
            if (positiveBonus.size > 0) {
              lines.push(`${t('bonus')}: ${formatSums(positiveBonus, locale).join(' · ')}`);
            }
            if (snapshot.spent) {
              const minutes = Math.max(1, Math.round(snapshot.spent.spanMs / 60000));
              const period = minutes >= 60 ? t('lastHour') : t('lastMinutes', { minutes: String(minutes) });
              const spentAmounts = formatSums(snapshot.spent.sums, locale);
              if (spentAmounts.length > 0) {
                spentText = `${period}: ${spentAmounts.join(' · ')}`;
                lines.push(`${t('spent')} ${period}: ${spentAmounts.join(' · ')}`);
                lines.push(t('spentNote'));
              }
            }
            lines.push(t('refresh'));
            title = lines.join('\n');
            if (busy) title = `${t('loading')}\n${title}`;
          }

          const balanceText = compact ? amountText : `${t('balance')}: ${amountText}`;
          const text = spentText ? `${balanceText} · ${spentText}` : balanceText;
          return h('button', {
            type: 'button',
            'data-balance-indicator': snapshot.phase,
            'aria-label': `${text}. ${title.replace(/\n/g, '. ')}`,
            'aria-busy': busy || snapshot.phase === 'loading',
            disabled: busy,
            title,
            onClick: () => { void load(true); },
            style: {
              order: 3,
              display: 'inline-flex',
              alignItems: 'center',
              flex: '0 1000 auto',
              minWidth: '0',
              maxWidth: '100%',
              boxSizing: 'border-box',
              padding: '1px 4px',
              border: '0',
              borderRadius: 'var(--dsw-radius-sm, 6px)',
              background: 'transparent',
              appearance: 'none',
              color: 'var(--dsw-alias-label-secondary)',
              fontFamily: 'inherit',
              fontSize: 'calc(var(--dsh-content-font-size-secondary, 13px) - 1px)',
              fontWeight: 400,
              fontVariantNumeric: 'tabular-nums',
              lineHeight: 'calc(20px + var(--dsh-content-font-delta-secondary, 0px))',
              whiteSpace: 'nowrap',
              cursor: busy ? 'default' : 'pointer',
              opacity: busy ? 0.65 : 1,
            },
          }, h('span', {
            style: {
              display: 'block',
              minWidth: '0',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            },
          }, text));
        }

        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'deepseek-balance',
          order: 20,
          locale: NS,
        }, BalanceIndicator));
      },
    };
  },
});
