#!/usr/bin/env node
// Undoes an account merge: recreates an account that was merged into another one and moves its
// movements, recurring items and goals back to it, using a database backup taken BEFORE the merge.
// Everything else (new movements, the synced account, its bank link) is left untouched.
// Runs inside the app container:
//
//   docker compose exec ledgernest node scripts/unmerge-account.js --from /data/restore-src.db --user <email>
//   docker compose exec ledgernest node scripts/unmerge-account.js --from /data/restore-src.db --user <email> --account <id> --apply
//
// Without --account it only lists the accounts that exist in the backup but not now (with their ids).
// Without --apply it only prints a preview. The current data is saved to
// /data/user_data-finance-<user>-<timestamp>.json before writing.
// Close every LedgerNest tab before --apply: an open tab could overwrite the result.

const Database = require('better-sqlite3')
const fs = require('fs')
const path = require('path')

const args = process.argv.slice(2)
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined }
const from = opt('--from')
const email = opt('--user')
const accountId = opt('--account')
const apply = args.includes('--apply')
const dataDir = process.env.DATA_DIR || '/data'

if (!from || !email) {
  console.error('Usage: node scripts/unmerge-account.js --from <backup.db> --user <email> [--account <id>] [--apply]')
  process.exit(1)
}

const backup = new Database(from, { readonly: true, fileMustExist: true })
const current = new Database(path.join(dataDir, 'ledgernest.db'), { fileMustExist: true })
const read = (db) => {
  const row = db.prepare(`SELECT data, updated_at FROM user_data WHERE user_email = ? AND key = 'finance'`).get(email)
  return row ? { data: JSON.parse(row.data), updatedAt: row.updated_at } : null
}
const old = read(backup)
const now = read(current)
if (!old || !now) { console.error('No finance data for that user in the backup or in the current database.'); process.exit(1) }

const nowAccounts = new Map((now.data.accounts || []).map((a) => [a.id, a]))
const gone = (old.data.accounts || []).filter((a) => !nowAccounts.has(a.id))
console.log(`backup saved ${old.updatedAt} · current data ${now.updatedAt}`)
console.log('accounts in backup but not present now:')
for (const a of gone) {
  const n = (old.data.transactions || []).filter((t) => t.accountId === a.id).length
  console.log(`  ${a.name} [${a.id}] · ${a.type} · ${n} movements in the backup`)
}
if (!accountId) { console.log('\nPass --account <id> to preview the split.'); process.exit(0) }

const acct = gone.find((a) => a.id === accountId)
if (!acct) { console.error(`Account ${accountId} is not a deleted account of the backup.`); process.exit(1) }

const nowTxById = new Map((now.data.transactions || []).map((t) => [t.id, t]))
const nowEbIds = new Set((now.data.transactions || []).filter((t) => t.ebId).map((t) => t.ebId))
const oldTxs = (old.data.transactions || []).filter((t) => t.accountId === accountId)
// Present now (moved to another account by the merge) → move back; absent → it was dropped as a
// duplicate of a bank movement, bring it back only if that bank movement is not there either.
const toMove = oldTxs.filter((t) => nowTxById.has(t.id) && nowTxById.get(t.id).accountId !== accountId)
const toAdd = oldTxs.filter((t) => !nowTxById.has(t.id) && !(t.ebId && nowEbIds.has(t.ebId)))
const recurring = (now.data.recurringItems || []).filter((r) =>
  (old.data.recurringItems || []).some((o) => o.id === r.id && o.accountId === accountId))
const goals = (now.data.goals || []).filter((g) =>
  (old.data.goals || []).some((o) => o.id === g.id && o.accountId === accountId))

console.log(`\nwould recreate account "${acct.name}" [${acct.id}]`)
console.log(`  move back ${toMove.length} movements, re-add ${toAdd.length} dropped ones, ${recurring.length} recurring items, ${goals.length} goals`)
if (!apply) { console.log('  (preview only — add --apply to write)'); process.exit(0) }

const stamp = new Date().toISOString().replace(/[:.]/g, '-')
const savedTo = path.join(dataDir, `user_data-finance-${email.replace(/[^a-z0-9]+/gi, '_')}-${stamp}.json`)
fs.writeFileSync(savedTo, JSON.stringify(now.data))

const moveIds = new Set(toMove.map((t) => t.id))
const recIds = new Set(recurring.map((r) => r.id))
const goalIds = new Set(goals.map((g) => g.id))
const next = {
  ...now.data,
  accounts: [...(now.data.accounts || []), acct],
  transactions: [
    ...toAdd,
    ...(now.data.transactions || []).map((t) => (moveIds.has(t.id) ? { ...t, accountId } : t)),
  ],
  recurringItems: (now.data.recurringItems || []).map((r) => (recIds.has(r.id) ? { ...r, accountId } : r)),
  goals: (now.data.goals || []).map((g) => (goalIds.has(g.id) ? { ...g, accountId } : g)),
}
current.prepare(`UPDATE user_data SET data = ?, updated_at = datetime('now') WHERE user_email = ? AND key = 'finance'`)
  .run(JSON.stringify(next), email)
console.log(`restored. Previous data saved to ${savedTo}`)
