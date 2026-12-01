import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { assignUnmatched, listUnmatched, rejectUnmatched, requireAdmin, type ReviewStatus } from './admin'
import { createSession, requireUser } from './auth'
import { getEconomics, getPayGate, getPoolStatus, getTreasuryStats, isPoolOpen, sellCard, updatePool } from './buyback'
import { sql } from './db'
import { ApiError } from './errors'
import { mockSource, transferSource } from './canton'
import { BUYBACK_FUNDING_PCT, CRAFT_FEE_CC, TREASURY_PARTY_ID } from './config'
import { CRAFT_COPIES, craftCard } from './craft'
import { runDepositWorkerOnce, startDepositWorker } from './deposits'
import { addFreePackProgress, FREE_PACK_THRESHOLD } from './game'
import { getLeaderboard } from './leaderboard'
import { openPack } from './packs'
import { movePlay } from './play'
import { effectiveOdds, isTierId, listTiers, minBuybackCc, topBuybackCc } from './tiers'
import { convertToPlay, getVault, listWithdrawals, markWithdrawalPaid, rejectWithdrawal, requestWithdrawal } from './vault'

const PORT = Number(process.env.API_PORT ?? 3001)
const DEV_ENDPOINTS = process.env.ENABLE_DEV_ENDPOINTS === '1'
const MAX_BODY_BYTES = 10_000

function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(body))
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    const buf = chunk as Buffer
    size += buf.length
    if (size > MAX_BODY_BYTES) throw new ApiError(413, 'BODY_TOO_LARGE', 'Request body too large')
    chunks.push(buf)
  }
  if (size === 0) return {}
  try {
    const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error('not object')
    return parsed as Record<string, unknown>
  } catch {
    throw new ApiError(400, 'BAD_JSON', 'Body must be a JSON object')
  }
}

interface UserRow {
  id: string
  canton_wallet_address: string | null
  deposit_memo: string
  play_balance_cc: string
  free_pack_progress: number
  free_packs_available: number
  cc_balance: string
}

async function getProfile(userId: string) {
  const [u] = await sql<UserRow[]>`
    SELECT id, canton_wallet_address, deposit_memo, play_balance_cc::text AS play_balance_cc, free_pack_progress,
           free_packs_available, cc_balance::text AS cc_balance
    FROM users WHERE id = ${userId}`
  if (!u) throw new ApiError(404, 'USER_NOT_FOUND', 'User not found')
  return {
    id: u.id,
    cantonWalletAddress: u.canton_wallet_address,
    depositMemo: u.deposit_memo,
    /** Spendable $CC for packs and crafting. Not withdrawable. */
    playBalanceCc: u.play_balance_cc,
    freePackProgress: u.free_pack_progress,
    freePacksAvailable: u.free_packs_available,
    freePackThreshold: FREE_PACK_THRESHOLD,
    /** Vault: buyback earnings. Withdrawable, or convertible into play balance. */
    ccBalance: u.cc_balance,
    // Status only. The pool balance and reserve are admin-only.
    buyback: { open: await isPoolOpen() },
  }
}

async function getCatalogInfo() {
  const odds = await sql<{ rarity: string; cards: number; drop_pct: string }[]>`
    SELECT rarity, count(*)::int AS cards,
           round(100.0 * sum(drop_weight) / sum(sum(drop_weight)) OVER (), 2)::text AS drop_pct
    FROM cards_catalog WHERE is_active
    GROUP BY rarity ORDER BY min(power_score)`
  const cards = await sql<
    { id: string; name: string; description: string; rarity: string; power_score: number; buyback_cc: string; image_url: string }[]
  >`
    SELECT id, name, description, rarity, power_score, buyback_cc::text AS buyback_cc, image_url
    FROM cards_catalog WHERE is_active
    ORDER BY power_score DESC, id`
  const tiers = await listTiers()
  return {
    odds: odds.map((o) => ({ rarity: o.rarity, cards: o.cards, dropPct: Number(o.drop_pct) })),
    cards: cards.map((c) => ({
      id: c.id,
      name: c.name,
      rarity: c.rarity,
      powerScore: c.power_score,
      buybackCc: c.buyback_cc,
      imageUrl: c.image_url,
      description: c.description,
    })),
    buybackFundingPct: BUYBACK_FUNDING_PCT,
    tiers: tiers.map((t) => ({
      tier: t.tier,
      name: t.name,
      description: t.description,
      priceCc: t.priceCc,
      cards: t.cards,
      minRarity: t.minRarity,
      // Per card as players experience it, including the guaranteed card (tier.odds are the per-slot rolls).
      odds: effectiveOdds(t),
      slotOdds: t.odds,
      buyback: t.buyback,
      minBuybackCc: minBuybackCc(t),
      topBuybackCc: topBuybackCc(t),
      imageUrl: t.imageUrl,
    })),
  }
}

async function getInventory(userId: string) {
  const rows = await sql<
    {
      card_id: string
      name: string
      rarity: string
      power_score: number
      image_url: string
      copies: number
      sellable: { id: string; buybackCc: string; tier: string | null }[]
    }[]
  >`
    SELECT c.id AS card_id, c.name, c.rarity, c.power_score, c.image_url, count(*)::int AS copies,
           coalesce(
             json_agg(json_build_object('id', uc.id, 'buybackCc', uc.buyback_cc::text, 'tier', uc.source_tier)
                      ORDER BY uc.buyback_cc, uc.acquired_at, uc.id) FILTER (WHERE uc.buyback_cc > 0),
             '[]'::json) AS sellable
    FROM user_cards uc JOIN cards_catalog c ON c.id = uc.card_id
    WHERE uc.user_id = ${userId} AND NOT uc.is_burned
    GROUP BY c.id
    ORDER BY c.power_score DESC, c.id`
  const totalPower = rows.reduce((sum, r) => sum + r.power_score * r.copies, 0)
  const canPay = await getPayGate()
  return {
    totalPower,
    cards: rows.map((r) => ({
      cardId: r.card_id,
      name: r.name,
      rarity: r.rarity,
      powerScore: r.power_score,
      imageUrl: r.image_url,
      copies: r.copies,
      // Copies that can be sold, cheapest first. Each carries the price snapshotted when it was pulled.
      // `payable` is a yes/no from the server; the pool balance itself is admin-only.
      sellable: r.sellable.map((c) => ({ ...c, payable: canPay(c.buybackCc) })),
    })),
  }
}

async function route(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const key = `${req.method} ${url.pathname}`

  // Admin payout actions carry the withdrawal id in the path.
  const payout = req.method === 'POST' ? url.pathname.match(/^\/admin\/withdrawals\/([0-9a-fA-F-]{36})\/(paid|reject)$/) : null
  if (payout) {
    requireAdmin(req)
    const body = await readJson(req)
    const note = typeof body.note === 'string' ? body.note : null
    if (payout[2] === 'paid') {
      const txHash = typeof body.tx_hash === 'string' ? body.tx_hash : null
      return send(res, 200, { withdrawal: await markWithdrawalPaid(payout[1], txHash, note) })
    }
    return send(res, 200, await rejectWithdrawal(payout[1], note))
  }

  switch (key) {
    case 'GET /health':
      return send(res, 200, { ok: true })

    case 'POST /session': {
      const { token, userId } = await createSession()
      return send(res, 201, { token, profile: await getProfile(userId) })
    }

    case 'GET /catalog':
      return send(res, 200, await getCatalogInfo())

    case 'GET /me':
      return send(res, 200, await getProfile(await requireUser(req)))

    case 'GET /cards':
      return send(res, 200, await getInventory(await requireUser(req)))

    case 'POST /packs/open': {
      const userId = await requireUser(req)
      const body = await readJson(req)
      if (!isTierId(body.pack_type)) {
        throw new ApiError(400, 'BAD_PACK_TYPE', "pack_type must be 'BRONZE', 'SILVER', 'GOLD' or 'FREE'")
      }
      return send(res, 200, await openPack(userId, body.pack_type))
    }

    case 'GET /deposit-info': {
      const userId = await requireUser(req)
      const profile = await getProfile(userId)
      const recent = await sql<
        { tx_hash: string; amount_cc: string; status: string; created_at: Date }[]
      >`
        SELECT tx_hash, amount_cc::text, status, created_at
        FROM payment_transactions WHERE user_id = ${userId}
        ORDER BY created_at DESC LIMIT 8`
      return send(res, 200, {
        treasuryAddress: TREASURY_PARTY_ID,
        depositSource: transferSource.name,
        depositMemo: profile.depositMemo,
        craftFeeCc: CRAFT_FEE_CC,
        craftCopies: CRAFT_COPIES,
        recent: recent.map((r) => ({
          txHash: r.tx_hash,
          amountCc: r.amount_cc,
          status: r.status,
          createdAt: r.created_at.toISOString(),
        })),
      })
    }

    case 'GET /admin/unmatched': {
      requireAdmin(req)
      const raw = url.searchParams.get('status') ?? 'PENDING'
      if (raw !== 'PENDING' && raw !== 'RESOLVED' && raw !== 'REJECTED') {
        throw new ApiError(400, 'BAD_STATUS', 'status must be PENDING, RESOLVED or REJECTED')
      }
      return send(res, 200, { deposits: await listUnmatched(raw as ReviewStatus) })
    }

    case 'POST /admin/unmatched/assign': {
      requireAdmin(req)
      const body = await readJson(req)
      if (typeof body.tx_hash !== 'string' || typeof body.user_ref !== 'string' || !body.user_ref.trim()) {
        throw new ApiError(400, 'BAD_REQUEST', 'tx_hash and user_ref (memo code or user id) are required')
      }
      return send(res, 200, await assignUnmatched(body.tx_hash, body.user_ref, body.link_wallet === true))
    }

    case 'POST /admin/unmatched/reject': {
      requireAdmin(req)
      const body = await readJson(req)
      if (typeof body.tx_hash !== 'string') throw new ApiError(400, 'BAD_REQUEST', 'tx_hash is required')
      const note = typeof body.note === 'string' ? body.note.slice(0, 300) : null
      await rejectUnmatched(body.tx_hash, note)
      return send(res, 200, { ok: true })
    }

    case 'POST /cards/buyback': {
      const userId = await requireUser(req)
      const body = await readJson(req)
      const receipt = await sellCard(userId, body.user_card_id)
      return send(res, 200, { receipt, profile: await getProfile(userId) })
    }

    case 'GET /admin/buyback': {
      requireAdmin(req)
      return send(res, 200, { pool: await getPoolStatus(), economics: await getEconomics(), treasury: await getTreasuryStats() })
    }

    case 'POST /admin/buyback': {
      requireAdmin(req)
      const body = await readJson(req)
      const pool = await updatePool({
        paused: typeof body.paused === 'boolean' ? body.paused : undefined,
        reserveFloorCc: body.reserve_floor_cc === undefined ? undefined : String(body.reserve_floor_cc),
        topUpCc: body.top_up_cc === undefined ? undefined : String(body.top_up_cc),
      })
      return send(res, 200, { pool, economics: await getEconomics(), treasury: await getTreasuryStats() })
    }

    case 'GET /vault':
      return send(res, 200, await getVault(await requireUser(req)))

    case 'POST /vault/withdraw': {
      const userId = await requireUser(req)
      const body = await readJson(req)
      return send(res, 200, await requestWithdrawal(userId, body.amount_cc, body.destination_party_id))
    }

    case 'POST /vault/convert-to-play': {
      const userId = await requireUser(req)
      const body = await readJson(req)
      const result = await convertToPlay(userId, body.amount_cc)
      return send(res, 200, { ...result, profile: await getProfile(userId) })
    }

    case 'GET /admin/withdrawals': {
      requireAdmin(req)
      const raw = url.searchParams.get('status') ?? 'PENDING'
      if (raw !== 'PENDING' && raw !== 'PAID' && raw !== 'REJECTED') {
        throw new ApiError(400, 'BAD_STATUS', 'status must be PENDING, PAID or REJECTED')
      }
      return send(res, 200, { withdrawals: await listWithdrawals(raw) })
    }

    case 'POST /cards/craft': {
      const userId = await requireUser(req)
      const body = await readJson(req)
      if (typeof body.card_id !== 'string' || body.card_id.length === 0 || body.card_id.length > 64) {
        throw new ApiError(400, 'BAD_CARD', 'card_id is required')
      }
      return send(res, 200, await craftCard(userId, body.card_id))
    }

    case 'GET /feed/pulls': {
      await requireUser(req)
      const rows = await sql<{ name: string; rarity: string; source: string; player: string; seconds_ago: number }[]>`
        SELECT c.name, c.rarity, uc.source_tier AS source,
               'Player ' || upper(left(uc.user_id::text, 4)) AS player,
               extract(epoch FROM now() - uc.acquired_at)::int AS seconds_ago
        FROM user_cards uc JOIN cards_catalog c ON c.id = uc.card_id
        WHERE uc.source_tier IN ('BRONZE', 'SILVER', 'GOLD', 'FREE') AND c.rarity <> 'COMMON'
        ORDER BY uc.acquired_at DESC
        LIMIT 10`
      return send(res, 200, {
        pulls: rows.map((r) => ({
          cardName: r.name,
          rarity: r.rarity,
          packType: r.source,
          player: r.player,
          secondsAgo: Math.max(0, r.seconds_ago),
        })),
      })
    }

    case 'GET /leaderboard':
      return send(res, 200, await getLeaderboard(await requireUser(req)))

    // Development helpers (ENABLE_DEV_ENDPOINTS=1). They stand in for the
    // validated match feed and the $CC deposit worker, which come later.
    case 'POST /dev/match-complete': {
      if (!DEV_ENDPOINTS) break
      return send(res, 200, await addFreePackProgress(await requireUser(req), 1))
    }
    case 'POST /dev/deposit': {
      if (!DEV_ENDPOINTS) break
      if (transferSource.name !== 'mock') {
        throw new ApiError(409, 'LIVE_SOURCE', 'Deposits are read from the live Canton feed. Send a real $CC transfer instead.')
      }
      const userId = await requireUser(req)
      const body = await readJson(req)
      const amount = String(body.amount_cc ?? '')
      if (!/^\d+(\.\d{1,10})?$/.test(amount) || Number(amount) <= 0 || Number(amount) > 100_000) {
        throw new ApiError(400, 'BAD_AMOUNT', 'amount_cc must be a positive decimal up to 100000')
      }
      const txHash = typeof body.tx_hash === 'string' && /^[\w-]{8,80}$/.test(body.tx_hash) ? body.tx_hash : undefined
      const profile = await getProfile(userId)
      // The simulated payer puts the player's deposit memo in the transfer, like a real Canton transfer would.
      const transfer = mockSource.push({ amountCc: amount, memo: profile.depositMemo, txHash })
      const worker = await runDepositWorkerOnce()
      return send(res, 200, { txHash: transfer.txHash, worker })
    }
    case 'POST /dev/fund-buyback': {
      if (!DEV_ENDPOINTS) break
      await requireUser(req)
      const body = await readJson(req)
      await updatePool({ topUpCc: String(body.amount_cc ?? '10') })
      return send(res, 200, { ok: true })
    }
    case 'POST /dev/grant-play': {
      if (!DEV_ENDPOINTS) break
      const userId = await requireUser(req)
      const body = await readJson(req)
      const amount = String(body.amount_cc ?? '')
      if (!/^\d+(\.\d{1,10})?$/.test(amount) || Number(amount) <= 0 || Number(amount) > 10_000) {
        throw new ApiError(400, 'BAD_AMOUNT', 'amount_cc must be a positive decimal up to 10000')
      }
      await sql.begin(async (tx) => {
        await tx`SELECT 1 FROM users WHERE id = ${userId} FOR UPDATE`
        await movePlay(tx, userId, amount, 'DEV_GRANT')
      })
      return send(res, 200, await getProfile(userId))
    }
  }
  throw new ApiError(404, 'NOT_FOUND', 'Route not found')
}

const server = createServer((req, res) => {
  route(req, res).catch((err: unknown) => {
    if (err instanceof ApiError) return send(res, err.status, { error: err.message, code: err.code })
    console.error('[api] unhandled error', err)
    send(res, 500, { error: 'Internal server error', code: 'INTERNAL' })
  })
})

server.listen(PORT, () => console.log(`[api] listening on :${PORT} (dev endpoints: ${DEV_ENDPOINTS})`))
startDepositWorker()

getEconomics()
  .then((e) => {
    for (const t of e.tiers) {
      const line = `${t.name}: selling every card pays ~${t.expectedPayoutCc} $CC (${t.expectedPctOfPrice}% of price) vs ${t.fundingCc} $CC funded (${Math.round(t.ratio * 100)}%), jackpot ${t.jackpotMultiple}x`
      if (t.safe) console.log(`[buyback] ${line}`)
      else console.warn(`[buyback] ${line}. WARNING: payouts exceed funding, lower this tier's buyback prices.`)
    }
  })
  .catch((err: unknown) => console.error('[buyback] economics check failed', err))
