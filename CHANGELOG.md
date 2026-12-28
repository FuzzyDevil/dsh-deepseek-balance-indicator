# Changelog / История изменений

## 1.2.0 — 2026-12-28

### English

- Added support for DeepSeek Harness 0.4.0-rc.1: `engines.dsh` is now `^0.4.0-rc.1`.
- Migrated the Cordis account service key from `remote.account` to `remote:account`, as DSH 0.4.0 requires for associated services.
- Verified the `conversation.composer.dock` slot, account UI state and `remote.account.getBalance` against DSH 0.4.0-rc.1; the balance and hourly spending estimate work as before.
- DSH 0.3.x users stay on 1.1.0.

### Русский

- Добавлена поддержка DeepSeek Harness 0.4.0-rc.1: `engines.dsh` теперь `^0.4.0-rc.1`.
- Ключ внедрения сервиса аккаунта переведён с `remote.account` на `remote:account` — этого требует DSH 0.4.0 для связанных сервисов.
- Слот `conversation.composer.dock`, состояние аккаунта и `remote.account.getBalance` сверены с DSH 0.4.0-rc.1; баланс и оценка расходов за час работают как прежде.
- Пользователям DSH 0.3.x остаётся версия 1.1.0.

## 1.1.0

- Release for DeepSeek Harness 0.3.x.
