import { toast } from 'sonner'
import type { BuybackReceipt, Inventory as InventoryData } from '@/lib/api'
import { trimDecimal } from '@/lib/format'
import { CardFront } from './CardFace'
import { SellButton } from './SellButton'

interface InventoryProps {
  inventory: InventoryData
  onChanged: () => Promise<void>
}

export function Inventory({ inventory, onChanged }: InventoryProps) {
  const handleSold = (receipt: BuybackReceipt) => {
    toast.success(`Sold ${receipt.name} for ${trimDecimal(receipt.amountCc)} $CC`)
    void onChanged()
  }

  return (
    <section className="glass-card rounded-3xl p-5">
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="display text-xl font-bold">Your $CPACK collection</h2>
        <span className="mono text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
          {inventory.cards.length} unique
        </span>
      </div>

      {inventory.cards.length === 0 ? (
        <p className="text-sm text-pretty" style={{ color: 'var(--muted)' }}>
          Your collection is empty. Open a pack to pull your first cards.
        </p>
      ) : (
        <div className="grid grid-cols-3 items-start gap-3 sm:grid-cols-4">
          {inventory.cards.map((c) => {
            const sellable = c.sellable[0]
            return (
              <div key={c.cardId}>
                <div className="aspect-[5/8]">
                  <CardFront name={c.name} rarity={c.rarity} powerScore={c.powerScore} copies={c.copies} imageUrl={c.imageUrl} />
                </div>
                {sellable && (
                  <SellButton
                    key={sellable.id}
                    card={{ instanceId: sellable.id, name: c.name, buybackCc: sellable.buybackCc, canSell: true, payable: sellable.payable }}
                    soldAmount={null}
                    onSold={handleSold}
                  />
                )}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
