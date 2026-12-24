# DeepSeek balance indicator for DSH

[English](README.md) | [Русский](README.ru.md)

Shows the available DeepSeek account balance in the status row below the message composer, to the right of the DeepSeek tariff indicator.

- In its normal state the indicator shows the sum of the topped-up and granted (bonus) balance: `Balance: ¥…`.
- Next to it, it shows an estimate of spending over the last hour: `· last hour: …`. While history is shorter than an hour, the label reports only the available period: `· last 17 min: …`.
- Hover shows the breakdown: topped-up and bonus balance.
- Click refreshes the balance.
- The balance is also requested when the indicator mounts, when the account state changes, when the window becomes visible again and every 60 seconds.
- If no DeepSeek account is signed in, the indicator is hidden. If a request fails, `—` is shown instead of the amount; clicking retries.
- On narrow screens the "Balance" label is hidden and only the amount remains.

## Hourly spending estimate

The plugin already polls the balance once a minute, so it keeps observed totals in a browser-local history (up to two hours, about 120 samples) and calculates spending as the sum of balance decreases over the last hour. This is an estimate: top-ups are not counted as spending, and if the app was not running, part of the interval may not have been observed. In the first minutes after installation the label shows the available period — for example, `last 17 min`. After an hour of samples it becomes `last hour`.

The history is stored only locally in the app's `localStorage` (key `dsh.deepseek-balance.local-history.v1`) and is not sent anywhere. It is cleared when you sign out of the DeepSeek account. Balance values are not stored in the plugin files.

## Requirements

- DeepSeek Harness 0.3.0-rc.4 or newer.
- The built-in DeepSeek account sign-in plugin enabled, with a signed-in account. The balance comes from the same DeepSeek account as in Settings → Account.
- The plugin does not show balances for API keys of third-party providers.

## Installation

### From GitHub

```sh
dsh plugin --profile desktop add github:fuzzydevil/dsh-deepseek-balance-indicator
```

Or in the UI: **Plugins → Add plugin** → paste `github:fuzzydevil/dsh-deepseek-balance-indicator` → **Install**.

### From a local folder

In DSH open **Plugins → Add plugin** and select the `deepseek-balance-indicator` folder (it must contain `package.json`). After installation the indicator appears in the row below the composer; refresh the page if it does not appear immediately.

Or from the command line:

```sh
dsh plugin --profile desktop add ./deepseek-balance-indicator
```

## How it works

The plugin adds a separate `deepseek-balance` entry to the built-in `conversation.composer.dock` slot with CSS order `order: 3`, so it sits to the right of the tariff indicator. Data is requested through the built-in `ctx.remote.account.getBalance` for the selected DeepSeek account; no DSH client packages are imported — only `react`. The plugin does not send the balance anywhere; to calculate the hourly estimate it keeps only a local rolling history of the totals in `localStorage`.
