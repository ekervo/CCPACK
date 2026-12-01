export type Rarity = 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY'
export type PackType = 'BRONZE' | 'SILVER' | 'GOLD' | 'FREE'

export interface Profile {
  id: string
  cantonWalletAddress: string | null
  depositMemo: string
  /** Exact decimal string: spendable $CC for packs and crafting. Cannot be withdrawn. */
  playBalanceCc: string
  freePackProgress: number
  freePacksAvailable: number
  freePackThreshold: number
  /** Exact decimal string: the vault, $CC earned from buybacks. Withdrawable or convertible to play balance. */
  ccBalance: string
  /** Yes/no only. The pool balance is never sent to players. */
  buyback: { open: boolean }
}

export interface OpenedCard {
  instanceId: string
  cardId: string
  name: string
  rarity: Rarity
  powerScore: number
  imageUrl: string
  sourceTier: PackType | 'CRAFT'
  /** Price snapshotted when this copy was pulled. */
  buybackCc: string
  canSell: boolean
  /** The buyback pool can pay this card right now (otherwise the UI shows "Buyback paused"). */
  payable: boolean
}

export interface OpenPackResult {
  packType: PackType
  cards: OpenedCard[]
  playBalanceCc: string
  freePacksAvailable: number
}

export interface InventoryCard {
  cardId: string
  name: string
  rarity: Rarity
  powerScore: number
  imageUrl: string
  copies: number
  /** Copies that can be sold, cheapest first, each with the price snapshotted at pull time. */
  sellable: { id: string; buybackCc: string; tier: string | null; payable: boolean }[]
}

export interface Inventory {
  totalPower: number
  cards: InventoryCard[]
}

export interface CatalogCardInfo {
  id: string
  name: string
  rarity: Rarity
  powerScore: number
  buybackCc: string
  imageUrl: string
  description: string
}

export interface PackTierInfo {
  tier: PackType
  name: string
  description: string
  priceCc: string
  cards: number
  minRarity: Rarity | null
  /** Percent per card as players experience it, including the guaranteed card. */
  odds: Record<Rarity, number>
  /** The configured per-slot rolls, before the guarantee. */
  slotOdds: Record<Rarity, number>
  /** Treasury price per card by rarity for this tier. */
  buyback: Record<Rarity, string>
  minBuybackCc: string
  topBuybackCc: string
  imageUrl: string
}

export interface CatalogInfo {
  odds: { rarity: Rarity; cards: number; dropPct: number }[]
  cards: CatalogCardInfo[]
  buybackFundingPct: number
  /** Packs on sale in storefront order (Bronze, Silver, Gold, Free). */
  tiers: PackTierInfo[]
}

export interface ProgressResult {
  freePackProgress: number
  freePacksAvailable: number
  grantedFreePack: boolean
}

export interface BuybackReceipt {
  ledgerId: string
  userCardId: string
  cardId: string
  name: string
  rarity: Rarity
  amountCc: string
  ccBalance: string
  createdAt: string
}

export interface PullFeedItem {
  cardName: string
  rarity: Rarity
  packType: PackType
  player: string
  secondsAgo: number
}

export interface Withdrawal {
  id: string
  destinationPartyId: string
  amountCc: string
  status: 'PENDING' | 'PAID' | 'REJECTED'
  txHash: string | null
  adminNote: string | null
  createdAt: string
  processedAt: string | null
  /** Anonymous player tag, only present in admin lists. */
  player: string | null
}

export interface VaultInfo {
  balanceCc: string
  minWithdrawCc: string
  /** The Party ID of the player's last withdrawal, offered as a convenience. */
  suggestedPartyId: string | null
  history: Withdrawal[]
}

export interface DepositRecord {
  txHash: string
  amountCc: string
  status: 'PENDING' | 'CONFIRMED' | 'FAILED'
  createdAt: string
}

export interface DepositInfo {
  treasuryAddress: string | null
  depositSource: string
  depositMemo: string
  craftFeeCc: string
  craftCopies: number
  recent: DepositRecord[]
}

export interface CraftResult {
  burnedInstanceIds: string[]
  feeCc: string
  playBalanceCc: string
  card: OpenedCard
}

export interface LeaderboardEntry {
  rank: number
  playerLabel: string
  power: number
  cards: number
  isYou: boolean
}

export interface Leaderboard {
  top: LeaderboardEntry[]
  you: LeaderboardEntry | null
  prizePoolCc: string
  prizeSharePct: number
  epochEndsAt: string
}

export interface DevDepositResult {
  txHash: string
  worker: { fetched: number; credited: number; duplicates: number; unmatched: number; invalid: number; creditedCc: number }
}

export interface UnmatchedDeposit {
  txHash: string
  senderAddress: string | null
  memo: string | null
  amountCc: string
  status: 'PENDING' | 'RESOLVED' | 'REJECTED'
  note: string | null
  resolvedUserId: string | null
  createdAt: string
  resolvedAt: string | null
}

export class ApiRequestError extends Error {
  readonly code: string
  readonly status: number

  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

const TOKEN_KEY = 'cpack.session'

export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const setToken = (token: string) => localStorage.setItem(TOKEN_KEY, token)
export const clearToken = () => localStorage.removeItem(TOKEN_KEY)

async function request<T>(method: 'GET' | 'POST', path: string, body?: unknown, tokenOverride?: string): Promise<T> {
  const headers: Record<string, string> = {}
  const token = tokenOverride ?? getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiRequestError(0, 'NETWORK', 'Cannot reach the game server.')
  }

  const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string }
  if (!res.ok) {
    throw new ApiRequestError(res.status, data.code ?? 'UNKNOWN', data.error ?? 'Request failed')
  }
  return data as T
}

export const api = {
  createSession: () => request<{ token: string; profile: Profile }>('POST', '/session'),
  me: () => request<Profile>('GET', '/me'),
  catalog: () => request<CatalogInfo>('GET', '/catalog'),
  inventory: () => request<Inventory>('GET', '/cards'),
  openPack: (packType: PackType) => request<OpenPackResult>('POST', '/packs/open', { pack_type: packType }),
  sellCard: (userCardId: string) =>
    request<{ receipt: BuybackReceipt; profile: Profile }>('POST', '/cards/buyback', { user_card_id: userCardId }),
  devFundBuyback: (amountCc: string) => request<unknown>('POST', '/dev/fund-buyback', { amount_cc: amountCc }),
  pullFeed: () => request<{ pulls: PullFeedItem[] }>('GET', '/feed/pulls'),
  vault: () => request<VaultInfo>('GET', '/vault'),
  withdraw: (amountCc: string, destinationPartyId: string) =>
    request<{ withdrawal: Withdrawal; balanceCc: string }>('POST', '/vault/withdraw', {
      amount_cc: amountCc,
      destination_party_id: destinationPartyId,
    }),
  convertToPlay: (amountCc: string) =>
    request<{ convertedCc: string; balanceCc: string; playBalanceCc: string; profile: Profile }>(
      'POST',
      '/vault/convert-to-play',
      { amount_cc: amountCc },
    ),
  depositInfo: () => request<DepositInfo>('GET', '/deposit-info'),
  craft: (cardId: string) => request<CraftResult>('POST', '/cards/craft', { card_id: cardId }),
  leaderboard: () => request<Leaderboard>('GET', '/leaderboard'),
  devDeposit: (amountCc: string, txHash?: string) =>
    request<DevDepositResult>('POST', '/dev/deposit', { amount_cc: amountCc, tx_hash: txHash }),
  devMatchComplete: () => request<ProgressResult>('POST', '/dev/match-complete'),
  devGrantPlay: (amountCc: string) => request<Profile>('POST', '/dev/grant-play', { amount_cc: amountCc }),
}

export interface AdminBuyback {
  pool: {
    paused: boolean
    balanceCc: string
    reserveFloorCc: string
    headroomCc: string
    open: boolean
    fundedTotalCc: string
    paidTotalCc: string
  }
  economics: {
    fundingPct: number
    safe: boolean
    tiers: {
      tier: PackType
      name: string
      priceCc: string
      expectedPayoutCc: number
      expectedPctOfPrice: number
      fundingCc: number
      ratio: number
      maxPayoutCc: number
      jackpotMultiple: number
      inTarget: boolean
      safe: boolean
    }[]
  }
  treasury: {
    totalDepositsCc: string
    depositCount: number
    pendingWithdrawalsCc: string
    pendingWithdrawalCount: number
    paidWithdrawalsCc: string
    vaultLiabilityCc: string
    playBalancesCc: string
  }
}

/** Admin endpoints use a separate bearer token (ADMIN_TOKEN on the server), never the player session. */
export const adminApi = {
  buyback: (token: string) => request<AdminBuyback>('GET', '/admin/buyback', undefined, token),
  updateBuyback: (token: string, change: { paused?: boolean; reserve_floor_cc?: string; top_up_cc?: string }) =>
    request<AdminBuyback>('POST', '/admin/buyback', change, token),
  list: (token: string, status: UnmatchedDeposit['status']) =>
    request<{ deposits: UnmatchedDeposit[] }>('GET', `/admin/unmatched?status=${status}`, undefined, token),
  assign: (token: string, txHash: string, userRef: string, linkWallet: boolean) =>
    request<{ creditedCc: string; userId: string; walletLinked: boolean }>(
      'POST',
      '/admin/unmatched/assign',
      { tx_hash: txHash, user_ref: userRef, link_wallet: linkWallet },
      token,
    ),
  reject: (token: string, txHash: string, note: string) =>
    request<{ ok: true }>('POST', '/admin/unmatched/reject', { tx_hash: txHash, note }, token),
  withdrawals: (token: string, status: Withdrawal['status']) =>
    request<{ withdrawals: Withdrawal[] }>('GET', `/admin/withdrawals?status=${status}`, undefined, token),
  markPaid: (token: string, id: string, txHash: string, note: string) =>
    request<{ withdrawal: Withdrawal }>('POST', `/admin/withdrawals/${id}/paid`, { tx_hash: txHash, note }, token),
  rejectWithdrawal: (token: string, id: string, note: string) =>
    request<{ withdrawal: Withdrawal; refundedCc: string }>('POST', `/admin/withdrawals/${id}/reject`, { note }, token),
}
