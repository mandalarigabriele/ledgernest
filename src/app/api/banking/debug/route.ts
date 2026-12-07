import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { getDb } from '@/lib/db/schema'
import { getTransactions } from '@/lib/services/enableBanking'

// TEMPORARY diagnostics: GET /api/banking/debug?bank=Trade%20Republic
// Returns the last raw transactions from Enable Banking for the user's account at that bank.
// Read-only: nothing is saved. IBANs are masked. Remove once the mapping is fixed.
export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.email) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const bank = req.nextUrl.searchParams.get('bank') ?? 'Trade Republic'
  const db = getDb()
  const row = db.prepare(`
    SELECT a.uid, s.bank_name
    FROM banking_accounts a JOIN banking_sessions s ON s.id = a.session_id
    WHERE a.user_email = ? AND a.superseded_by IS NULL AND s.status = 'active'
      AND lower(s.bank_name) LIKE ?
    ORDER BY a.rowid DESC LIMIT 1
  `).get(session.user.email, `%${bank.toLowerCase()}%`) as { uid: string; bank_name: string } | undefined
  if (!row) return NextResponse.json({ error: `No active account found for "${bank}"` }, { status: 404 })

  const to = new Date().toISOString().slice(0, 10)
  const from = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10)
  try {
    const txs = await getTransactions(row.uid, from, to)
    const masked = JSON.stringify(txs.slice(0, 3), null, 2)
      .replace(/\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/g, 'IBAN-MASKED')
    return NextResponse.json({ bank: row.bank_name, total: txs.length, sample: JSON.parse(masked) })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 502 })
  }
}
