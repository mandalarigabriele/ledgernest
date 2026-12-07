'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { usePortfolioStore } from '@/stores/portfolioStore'
import { useFinanceStore } from '@/stores/financeStore'
import { useUIStore } from '@/stores/uiStore'
import type { AssetType, PortfolioPosition, Trade } from '@/types'
import Icon from '../Icon'
import EditTradeModal from './EditTradeModal'
import { realizedPnlByTrade } from '@/lib/utils/realizedPnl'
import { ModalPortal } from '@/components/shared/ModalPortal'

export default function EditPositionModal() {
  const t = useTranslations('modals')
  const tc = useTranslations('common')
  const { closeModal, modalProps } = useUIStore()
  const { updatePosition, trades, deleteTrade, backfillTradesFromTransactions } = usePortfolioStore()
  const { accounts } = useFinanceStore()
  const [editingTrade, setEditingTrade] = useState<Trade | null>(null)

  const pos = modalProps.position as PortfolioPosition | undefined

  const ASSET_TYPES: { value: AssetType; label: string; icon: string }[] = [
    { value: 'stock',     label: t('stockLabel'),    icon: 'azioni'  },
    { value: 'etf',       label: 'ETF',              icon: 'etf'     },
    { value: 'crypto',    label: 'Crypto',           icon: 'crypto'  },
    { value: 'bond',      label: t('bond'),          icon: 'report'  },
    { value: 'commodity', label: t('commodityLabel'), icon: 'globe'   },
  ]

  const [name,         setName]         = useState(pos?.name     ?? '')
  const [assetType,    setAssetType]    = useState<AssetType>(pos?.type ?? 'stock')
  const [sector,       setSector]       = useState(pos?.sector   ?? '')
  const [quantity,     setQuantity]     = useState(pos ? String(pos.quantity) : '')
  const [avgPrice,     setAvgPrice]     = useState(pos ? pos.avgPrice.toFixed(6).replace(/\.?0+$/, '') : '')
  const [broker,       setBroker]       = useState(pos?.broker   ?? '')
  const [purchaseDate, setPurchaseDate] = useState(pos?.purchaseDate ?? pos?.createdAt.slice(0, 10) ?? '')
  const [monetary,     setMonetary]     = useState(pos?.monetary  ?? false)

  if (!pos) return null

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const qty = parseFloat(quantity)
    const price = parseFloat(avgPrice)
    if (!qty || qty <= 0 || price < 0 || !pos) return
    updatePosition(pos.id, {
      name:         name.trim() || pos.ticker,
      type:         assetType,
      sector:       sector.trim() || undefined,
      quantity:     qty,
      avgPrice:     price,
      broker:       broker.trim(),
      purchaseDate: purchaseDate || undefined,
      monetary:     assetType === 'etf' ? monetary : undefined,
    })
    closeModal()
  }

  const qty   = parseFloat(quantity) || 0
  const price = parseFloat(avgPrice) || 0
  const totalCost = qty * price

  return (
    <ModalPortal>
    <div className="ledgernest-modal-overlay">
      <div className="ledgernest-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 500 }}>

        <div className="ledgernest-modal-header">
          <div>
            <div className="ledgernest-modal-title">{t('editPositionTitle')} · {pos.ticker}</div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
              {t('editPositionSub')}
            </div>
          </div>
          <button className="ledgernest-modal-close" onClick={closeModal}>
            <Icon name="close" size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="ledgernest-modal-body" style={{ gap: 18 }}>

            <div style={{ padding: '10px 14px', background: 'var(--bg-elevated)', borderRadius: 'var(--radius-md)', fontSize: 12, color: 'var(--text-secondary)' }}>
              <strong style={{ color: 'var(--text-primary)' }}>{t('notePrefix')}</strong> {t('editPositionNote')}
            </div>

            {/* Asset type */}
            <div className="ledgernest-field">
              <label className="ledgernest-label">{t('assetTypeLabel')}</label>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {ASSET_TYPES.map((a) => (
                  <button
                    key={a.value}
                    type="button"
                    onClick={() => setAssetType(a.value)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 6,
                      padding: '7px 13px', borderRadius: 'var(--radius-md)',
                      border: '1.5px solid',
                      borderColor: assetType === a.value ? 'var(--accent)' : 'var(--border-subtle)',
                      background: assetType === a.value ? 'var(--accent)' : 'transparent',
                      color: assetType === a.value ? '#fff' : 'var(--text-secondary)',
                      fontSize: 13, fontWeight: 500, cursor: 'pointer', transition: 'all .15s',
                    }}
                  >
                    <Icon name={a.icon} size={13} />
                    {a.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Monetary ETF toggle */}
            {assetType === 'etf' && (
              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', padding: '10px 14px', background: 'var(--bg-elevated)', borderRadius: 'var(--radius-md)' }}>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>ETF monetario</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>Trattato come liquidità nell&apos;allocazione</div>
                </div>
                <span
                  onClick={() => setMonetary(v => !v)}
                  style={{
                    display: 'inline-block', width: 36, height: 20, borderRadius: 10,
                    background: monetary ? 'var(--accent)' : 'var(--border)',
                    position: 'relative', transition: 'background 0.2s', cursor: 'pointer', flexShrink: 0,
                  }}
                >
                  <span style={{
                    position: 'absolute', top: 3, left: monetary ? 18 : 3,
                    width: 14, height: 14, borderRadius: '50%', background: '#fff',
                    transition: 'left 0.2s',
                  }} />
                </span>
              </label>
            )}

            {/* Name */}
            <div className="ledgernest-field">
              <label className="ledgernest-label">{t('nameLabel')}</label>
              <input
                className="ledgernest-input"
                type="text"
                placeholder={pos.ticker}
                value={name}
                onChange={(e) => setName(e.target.value)}
                style={{ height: 44, fontSize: 15 }}
              />
            </div>

            {/* Sector */}
            <div className="ledgernest-field">
              <label className="ledgernest-label">{t('sectorLabel')}</label>
              <input
                className="ledgernest-input"
                type="text"
                placeholder={t('sectorPlaceholder')}
                value={sector}
                onChange={(e) => setSector(e.target.value)}
                style={{ height: 44, fontSize: 15 }}
              />
            </div>

            {/* Quantity + Avg Price */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="ledgernest-field">
                <label className="ledgernest-label">
                  {t('quantityLabel')} *
                  {pos.type === 'crypto' && (
                    <span style={{ marginLeft: 6, fontSize: 11, color: 'var(--text-tertiary)' }}>(es. 0,18)</span>
                  )}
                </label>
                <input
                  className="ledgernest-input ledgernest-mono"
                  type="number" step="any" min="0.000001"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  required style={{ height: 44, fontSize: 15 }}
                />
              </div>
              <div className="ledgernest-field">
                <label className="ledgernest-label">
                  {t('avgPriceLabel')} ({pos.currency}) *
                  <span style={{ marginLeft: 6, fontSize: 11, color: 'var(--text-tertiary)' }}>{t('perUnit')}</span>
                </label>
                <input
                  className="ledgernest-input ledgernest-mono"
                  type="number" step="0.000001" min="0"
                  value={avgPrice}
                  onChange={(e) => setAvgPrice(e.target.value)}
                  required style={{ height: 44, fontSize: 15 }}
                />
              </div>
            </div>

            {/* Broker / Account */}
            <div className="ledgernest-field">
              <label className="ledgernest-label">{t('brokerAccountLabel')}</label>
              {accounts.length > 0 ? (
                <select
                  className="ledgernest-input"
                  value={accounts.find((a) => a.name === broker || a.broker === broker)?.name ?? broker}
                  onChange={(e) => setBroker(e.target.value)}
                  style={{ height: 44, fontSize: 14 }}
                >
                  <option value="">{t('noAccount')}</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.name}>{a.name}</option>
                  ))}
                  {broker && !accounts.some((a) => a.name === broker || a.broker === broker) && (
                    <option value={broker}>{broker}</option>
                  )}
                </select>
              ) : (
                <input
                  className="ledgernest-input"
                  type="text"
                  placeholder="es. Trade Republic"
                  value={broker}
                  onChange={(e) => setBroker(e.target.value)}
                  style={{ height: 44, fontSize: 15 }}
                />
              )}
            </div>

            {/* Purchase date */}
            <div className="ledgernest-field">
              <label className="ledgernest-label">{t('purchaseDateLabel')}</label>
              <input
                className="ledgernest-input ledgernest-mono"
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                style={{ height: 44, fontSize: 15 }}
              />
            </div>

            {/* Summary */}
            <div style={{
              display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8,
              padding: '12px 16px', background: 'var(--bg-elevated)',
              borderRadius: 'var(--radius-md)', fontSize: 13,
            }}>
              <div>
                <div style={{ color: 'var(--text-secondary)', marginBottom: 4 }}>{t('estTotalCost')}</div>
                <div style={{ fontWeight: 700 }}>{totalCost.toFixed(2)} {pos.currency}</div>
              </div>
              <div>
                <div style={{ color: 'var(--text-secondary)', marginBottom: 4 }}>{t('pricePerUnit')}</div>
                <div style={{ fontWeight: 700 }}>{price.toFixed(4)} {pos.currency}</div>
              </div>
            </div>

            {/* Trades history */}
            {(() => {
              const realized = realizedPnlByTrade(trades.filter((tr) => tr.positionId === pos.id))
              const posTrades = trades
                .filter((tr) => tr.positionId === pos.id)
                .sort((a, b) => b.date.localeCompare(a.date))
              if (posTrades.length === 0) return (
                <div style={{ padding: '12px 14px', background: 'var(--bg-elevated)', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {t('noTradesMsg')}
                  </div>
                  <button
                    type="button"
                    onClick={() => backfillTradesFromTransactions(pos.id)}
                    style={{ fontSize: 12, fontWeight: 600, padding: '5px 12px', borderRadius: 7, border: '1px solid var(--accent)', background: 'transparent', color: 'var(--accent)', cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0 }}
                  >
                    {t('linkTradesBtn')}
                  </button>
                </div>
              )
              return (
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.06em', color: 'var(--text-secondary)', marginBottom: 8 }}>
                    {t('tradeHistoryTitle', { n: posTrades.length })}
                    {(() => {
                      const sold = posTrades.filter((tr) => tr.type === 'sell' && realized.get(tr.id) !== undefined)
                      if (sold.length === 0) return null
                      const total = sold.reduce((s, tr) => s + (realized.get(tr.id) ?? 0), 0)
                      return (
                        <span style={{ marginLeft: 10, fontWeight: 700, letterSpacing: 0, color: total >= 0 ? 'var(--success)' : 'var(--danger)' }}>
                          {t('tradeRealizedTotal', { amount: `${total >= 0 ? '+' : ''}${total.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` })}
                        </span>
                      )
                    })()}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 220, overflowY: 'auto' }}>
                    {posTrades.map((tr) => (
                      <div key={tr.id} style={{
                        display: 'flex', alignItems: 'center', gap: 10,
                        padding: '8px 12px', borderRadius: 8,
                        background: 'var(--bg-elevated)',
                        fontSize: 13,
                      }}>
                        <span style={{
                          fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 4, flexShrink: 0,
                          background: tr.type === 'buy' ? 'color-mix(in oklch, var(--success) 15%, transparent)' : 'color-mix(in oklch, var(--danger) 15%, transparent)',
                          color: tr.type === 'buy' ? 'var(--success)' : 'var(--danger)',
                        }}>
                          {tr.type === 'buy' ? t('tradeBuyBadge') : t('tradeSellBadge')}
                        </span>
                        <span style={{ color: 'var(--text-tertiary)', flexShrink: 0, fontSize: 12 }}>{tr.date}</span>
                        <span style={{ flex: 1, fontVariantNumeric: 'tabular-nums' }}>
                          {tr.quantity} × {tr.price.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} {tr.currency}
                        </span>
                        {(tr.commission ?? 0) > 0 && (
                          <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{t('tradeCommission', { amount: tr.commission })}</span>
                        )}
                        {tr.type === 'sell' && realized.get(tr.id) !== undefined && (
                          <span style={{ fontSize: 11, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: (realized.get(tr.id) ?? 0) >= 0 ? 'var(--success)' : 'var(--danger)' }}>
                            {t('tradeRealizedPnl', { amount: `${(realized.get(tr.id) ?? 0) >= 0 ? '+' : ''}${(realized.get(tr.id) ?? 0).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` })}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => setEditingTrade(tr)}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)', padding: '2px 4px', borderRadius: 4 }}
                          onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
                          onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-tertiary)')}
                        >
                          <Icon name="edit" size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteTrade(tr.id)}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)', padding: '2px 4px', borderRadius: 4 }}
                          onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--danger)')}
                          onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-tertiary)')}
                        >
                          <Icon name="trash" size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )
            })()}
          </div>

        <div className="ledgernest-modal-footer">
          <button type="button" className="ledgernest-btn ledgernest-btn-ghost" onClick={closeModal}>
            {tc('cancel')}
          </button>
          <button
            type="submit"
            className="ledgernest-btn ledgernest-btn-primary"
            disabled={!quantity || !avgPrice || parseFloat(quantity) <= 0}
            style={{ opacity: quantity && avgPrice && parseFloat(quantity) > 0 ? 1 : 0.5 }}
          >
            {t('saveChanges')}
          </button>
        </div>
      </form>

      {editingTrade && (
        <EditTradeModal trade={editingTrade} onClose={() => setEditingTrade(null)} />
      )}
    </div>
  </div>
    </ModalPortal>
  )
}
