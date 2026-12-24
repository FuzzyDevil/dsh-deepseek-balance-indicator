window.__ModuleLoader__.load({
  id: '@local/deepseek-balance-indicator',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const NS = 'deepseekBalanceIndicator';
    const REFRESH_MS = 60000;

    const dictionaries = {
      en: {
        balance: 'Balance',
        loading: '…',
        unavailable: '—',
        toppedUp: 'Topped-up',
        bonus: 'Granted',
        refresh: 'Click to refresh',
        error: 'Could not load the balance',
      },
      ru: {
        balance: 'Баланс',
        loading: '…',
        unavailable: '—',
        toppedUp: 'Пополненный',
        bonus: 'Бонусный',
        refresh: 'Нажмите, чтобы обновить',
        error: 'Не удалось получить баланс',
      },
      zh: {
        balance: '余额',
        loading: '…',
        unavailable: '—',
        toppedUp: '充值余额',
        bonus: '赠金余额',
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

    return {
      inject: ['slots', 'locale', 'accountUi', 'remote', 'remote.account'],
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
              setSnapshot({
                phase: 'ready',
                wallets: Array.isArray(balance.value) ? balance.value : [],
                bonusWallets: Array.isArray(balance.bonusWallets) ? balance.bonusWallets : [],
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
            lines.push(t('refresh'));
            title = lines.join('\n');
            if (busy) title = `${t('loading')}\n${title}`;
          }

          const text = compact ? amountText : `${t('balance')}: ${amountText}`;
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
              flex: 'none',
              padding: '1px 8px',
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
          }, text);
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
