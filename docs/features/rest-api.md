# REST API

Scripts and automations can read and change Plans over HTTP with a personal
API key. Version 1 covers looking up Plans, Accounts, Categories, and Payees,
and listing, creating, editing, and deleting Transactions. It stays close to
[YNAB's API](https://api.ynab.com/v1) but uses Envelove's own names.

## Get a key

Open **Account settings → API keys**, name the key, and create it. The full
key is shown once; copy it then. A key can do anything you can do in the app,
in every Plan you own or were shared, so keep it private. Revoke it from the
same page.

A key stops working when it is revoked. Removing its owner from
`AUTH_ALLOWED_EMAILS` deletes all their keys, at the next restart or their next
request, whichever comes first; adding the address back doesn't restore them.

Send the key on every request:

```sh
export ENVELOVE=http://localhost:3000/api/v1
export KEY=envelove_...

curl -H "Authorization: Bearer $KEY" $ENVELOVE/user
# {"data":{"user":{"id":"Dxd94D9-…","email":"you@example.com"}}}
```

`x-api-key: <key>` works too. A browser sign-in cookie does not.

## Conventions

- Responses are JSON. Results are wrapped in `{ "data": … }`.
- Errors look like `{ "error": { "code": "account_closed", "message": "…" } }`.
  Branch on `code`; messages are in English and may change.
- Field names are snake_case.
- Dates are `YYYY-MM-DD`.
- Amounts are integers in milliunits: 1000 is one unit of the Plan's currency,
  so $12.34 is `12340` and an outflow of $12.34 is `-12340`. An amount must fit
  the currency, so `12345` is rejected for USD.
- Plans store no time zone. Routes that need "today", such as balances and
  whether a Transaction may be cleared, use the `time_zone` query parameter, an
  IANA name such as `America/New_York`, or UTC.

## Lookups

```sh
curl -H "Authorization: Bearer $KEY" $ENVELOVE/plans
```

| Route                           | Returns                                                                                                        |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `GET /user`                     | The key's owner.                                                                                               |
| `GET /plans`                    | `plans`: `id`, `name`, `country_code`, `currency_code`, `is_owner`, `created_at`.                              |
| `GET /plans/:planId/accounts`   | `accounts`: `id`, `name`, `type`, `closed`, and `balance`, `cleared_balance`, `uncleared_balance` as of today. |
| `GET /plans/:planId/categories` | `category_groups`, each with `id`, `name`, `kind`, and `categories` (`id`, `name`, `kind`, `hidden`).          |
| `GET /plans/:planId/payees`     | `payees`: `id`, `name`.                                                                                        |

Categories include Inflow: Ready to Assign (`kind: "ready_to_assign"`), which
income uses, and the credit card payment Categories, which the Plan screen
hides.

## Transactions

A Transaction looks like this:

```json
{
  "id": "cCA1h1hL7FB4737lrHIXq",
  "account_id": "JUqWEJIdklanMB_khl83a",
  "date": "2026-12-10",
  "amount": -45120,
  "memo": "Weekly shop",
  "cleared": false,
  "reconciled": false,
  "category_id": "hbTztloecYbqunqlfDf3I",
  "payee_id": "wGp69aaZSAeM33SoZdq1P",
  "payee_name": "Corner Market",
  "transfer_account_id": null,
  "transfer_transaction_id": null,
  "import_id": "bank-1001",
  "created_at": "2026-12-13T00:18:39.000Z",
  "updated_at": "2026-12-13T00:18:39.000Z"
}
```

A Transfer has `transfer_account_id` and `transfer_transaction_id`, the other
Account and its side of the Transfer, and no Payee.

### List

```sh
curl -H "Authorization: Bearer $KEY" \
  "$ENVELOVE/plans/$PLAN/transactions?since_date=2026-12-01&account_id=$ACCOUNT"
```

Transactions come oldest first. Filter with `since_date`, `account_id`,
`category_id`, and `payee_id`. `limit` is 100 by default and at most 500. When
more remain, `next_cursor` is set; send it back as `cursor` with the same
filters to get the next page. It is `null` on the last page.

### Create

Send one Transaction as `transaction`, or up to 500 as `transactions`:

```sh
curl -X POST -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  "$ENVELOVE/plans/$PLAN/transactions?time_zone=America/New_York" \
  -d '{
    "transactions": [
      {
        "account_id": "'$ACCOUNT'",
        "date": "2026-12-10",
        "amount": -45120,
        "payee_name": "Corner Market",
        "category_id": "'$GROCERIES'",
        "memo": "Weekly shop",
        "import_id": "bank-1001"
      }
    ]
  }'
```

| Field                 | Required | Notes                                                                             |
| --------------------- | -------- | --------------------------------------------------------------------------------- |
| `account_id`          | Yes      | An open Account in this Plan.                                                     |
| `date`                | Yes      |                                                                                   |
| `amount`              | Yes      | Milliunits, not zero. Negative for money leaving the Account.                     |
| `memo`                | No       | Up to 200 characters.                                                             |
| `cleared`             | No       | Defaults to the Plan's setting. A Transaction dated after today can't be cleared. |
| `category_id`         | No       | Leave it out for Uncategorized.                                                   |
| `payee_id`            | No       | An existing Payee.                                                                |
| `payee_name`          | No       | Uses the Payee with this name, ignoring case, or creates it.                      |
| `transfer_account_id` | No       | Makes a Transfer to this Account. Envelove creates the other side.                |
| `import_id`           | No       | Your own ID, up to 36 characters, such as your bank's. See below.                 |

Send at most one of `payee_id`, `payee_name`, and `transfer_account_id`; with
none, the Transaction has No Payee.

The response is 201 with `transaction_ids`, `transactions`, and
`duplicate_import_ids`. For a Transfer, both sides are returned.

**A batch is all or nothing.** If any Transaction is invalid, none are saved,
and the error names the problem. Fix it and send the whole batch again.

### Sending the same import twice

Give each Transaction an `import_id` from its source, and an Account keeps
only one Transaction per ID. When a batch contains an ID the Account already
has, that Transaction is skipped and its ID is listed in `duplicate_import_ids`;
the rest are created. So a script can resend everything it saw after a timeout
or a crash without creating duplicates.

```json
{
  "data": {
    "transaction_ids": [],
    "transactions": [],
    "duplicate_import_ids": ["bank-1001"]
  }
}
```

The same ID in two Accounts is two different Transactions. Editing a
Transaction in the app keeps its ID. Moving it to another Account keeps it too,
unless that Account already has the same ID, in which case the moved
Transaction loses it.

### Edit

`PATCH /plans/:planId/transactions/:transactionId` changes only the fields you
send, from the same list as create except `import_id`:

```sh
curl -X PATCH -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  "$ENVELOVE/plans/$PLAN/transactions/$TRANSACTION" \
  -d '{"category_id": "'$DINING'", "memo": "Birthday dinner"}'
```

It returns the updated `transaction`. Sending `payee_id` or `payee_name` on a
Transfer turns it into an ordinary Transaction and removes the other side;
sending another `transfer_account_id` moves the other side.

### Delete

```sh
curl -X DELETE -H "Authorization: Bearer $KEY" \
  "$ENVELOVE/plans/$PLAN/transactions/$TRANSACTION"
# {"data":{"deleted_transaction_ids":["Dk6nB0aY8R_hkxYBI9_8G"]}}
```

Deleting either side of a Transfer deletes both.

### Reconciled Transactions

The API won't change reconciled history. A change the app asks you to confirm
on a reconciled Transaction, such as a new amount or Payee, or deleting it,
returns 409 `reconciled`, and so does `cleared: false`. Make those changes in
the app. Edits the app allows without asking, such as the memo, date, or
Account, work.

## Errors

| Status | `code`                                | Meaning                                                                                  |
| ------ | ------------------------------------- | ---------------------------------------------------------------------------------------- |
| 400    | `invalid_request`                     | A field is missing or malformed. The message names it.                                   |
| 400    | `invalid_json`                        | The body isn't JSON.                                                                     |
| 400    | `invalid_amount`                      | The amount doesn't fit the Plan's currency.                                              |
| 400    | `invalid_category`, `invalid_payee`   | The ID isn't usable in this Plan.                                                        |
| 400    | `invalid_account`                     | A Transfer needs two different open Accounts.                                            |
| 400    | `invalid_cleared`                     | A Transaction dated after today can't be cleared.                                        |
| 400    | `invalid_time_zone`, `invalid_cursor` | The query parameter isn't valid.                                                         |
| 401    | `unauthorized`                        | No key was sent.                                                                         |
| 401    | `invalid_api_key`                     | The key is wrong, revoked, or its owner can no longer sign in.                           |
| 404    | `not_found`                           | The Plan, Account, or Transaction doesn't exist or isn't yours. So does an unknown path. |
| 405    | `method_not_allowed`                  | The path doesn't take that method.                                                       |
| 409    | `account_closed`                      | The Account is closed.                                                                   |
| 409    | `reconciled`                          | See Reconciled Transactions.                                                             |
| 429    | `rate_limited`                        | The key is over the hourly limit. Wait `Retry-After` seconds.                            |

## Rate limit

Keys have no limit unless the server sets `API_RATE_LIMIT_PER_HOUR`, such as
`200`. Each key then gets that many requests per hour, and a changed setting
applies to existing keys after a restart.

## Not in version 1

Budget months and assigning money, editing Accounts, Categories, and Payees,
split Transactions, and fetching only what changed since the last sync.
