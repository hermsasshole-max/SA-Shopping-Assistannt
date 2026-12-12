import { useState } from 'react';
import {
  Clock,
  CreditCard,
  Maximize2,
  Plus,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { RETAILERS } from '../data/saStaples';
import type { BarcodeFormat, LoyaltyCard, RetailerId } from '../types';
import { formatDateZa } from '../utils/formatters';
import { BarcodeSvg } from './BarcodeSvg';

interface LoyaltyWalletViewProps {
  cards: LoyaltyCard[];
  onSaveCard: (card: LoyaltyCard) => void;
  onDeleteCard: (id: string) => void;
}

const WALLET_RETAILERS: RetailerId[] = [
  'checkers',
  'pnp',
  'woolworths',
  'clicks',
  'dischem',
  'makro',
  'spar',
  'shoprite',
];

function getDaysUntilExpiry(iso?: string): number | null {
  if (!iso) return null;
  const target = new Date(iso);
  if (Number.isNaN(target.getTime())) return null;
  const diffMs = target.getTime() - Date.now();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export function LoyaltyWalletView({
  cards,
  onSaveCard,
  onDeleteCard,
}: LoyaltyWalletViewProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [retailerId, setRetailerId] = useState<RetailerId>('checkers');
  const [cardNumber, setCardNumber] = useState('');
  const [barcodeFormat, setBarcodeFormat] = useState<BarcodeFormat>('EAN13');
  const [holderName, setHolderName] = useState('');
  const [pointsBalance, setPointsBalance] = useState('');
  const [pointsExpiryDate, setPointsExpiryDate] = useState('');

  const [fullscreenCard, setFullscreenCard] = useState<LoyaltyCard | null>(null);
  const [boostScreen, setBoostScreen] = useState(true);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedNumber = cardNumber.trim();
    if (!cleanedNumber) return;

    const info = RETAILERS[retailerId];
    const parsedPoints = pointsBalance.trim()
      ? Math.max(0, parseInt(pointsBalance, 10) || 0)
      : undefined;

    const newCard: LoyaltyCard = {
      id: `card-${Date.now()}`,
      retailerId,
      programName: info.loyaltyProgramName,
      cardNumber: cleanedNumber,
      barcodeFormat,
      holderName: holderName.trim() || 'Primary Shopper',
      pointsBalance: parsedPoints,
      pointsExpiryDate: pointsExpiryDate || undefined,
      updatedAt: new Date().toISOString(),
    };

    onSaveCard(newCard);
    setCardNumber('');
    setHolderName('');
    setPointsBalance('');
    setPointsExpiryDate('');
    setShowAddForm(false);
  };

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <section className="bg-[#131B2E] border border-slate-800/90 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Offline SA Loyalty Barcode Wallet
          </h1>
          <p className="text-sm text-slate-300">
            Renders scannable EAN-13 and Code 128 SVG barcodes with zero mobile data required at
            checkout.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((prev) => !prev)}
          className="min-h-[48px] px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>{showAddForm ? 'Cancel' : 'Add Loyalty Card'}</span>
        </button>
      </section>

      {/* Add Card Form */}
      {showAddForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-[#131B2E] border border-slate-800/90 rounded-2xl p-5 space-y-4"
        >
          <h2 className="text-base font-semibold text-white">Add South African Loyalty Card</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <label className="space-y-1.5">
              <span className="text-xs text-slate-400">Retailer &amp; Program</span>
              <select
                value={retailerId}
                onChange={(e) => setRetailerId(e.target.value as RetailerId)}
                className="w-full min-h-[46px] px-3 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
              >
                {WALLET_RETAILERS.map((id) => (
                  <option key={id} value={id}>
                    {RETAILERS[id].name} ({RETAILERS[id].loyaltyProgramName})
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-xs text-slate-400">Card / Barcode Number</span>
              <input
                type="text"
                required
                value={cardNumber}
                onChange={(e) => setCardNumber(e.target.value)}
                placeholder="e.g. 6001234567890"
                className="w-full min-h-[46px] px-3 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm text-white font-mono-num focus:outline-none focus:border-blue-500"
              />
            </label>

            <label className="space-y-1.5">
              <span className="text-xs text-slate-400">Barcode Format</span>
              <select
                value={barcodeFormat}
                onChange={(e) => setBarcodeFormat(e.target.value as BarcodeFormat)}
                className="w-full min-h-[46px] px-3 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
              >
                <option value="EAN13">EAN-13 (12–13 digits)</option>
                <option value="CODE128">Code 128 (Any length / alphanumeric)</option>
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-xs text-slate-400">Cardholder Name (Optional)</span>
              <input
                type="text"
                value={holderName}
                onChange={(e) => setHolderName(e.target.value)}
                placeholder="e.g. Thabo M."
                className="w-full min-h-[46px] px-3 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </label>

            <label className="space-y-1.5">
              <span className="text-xs text-slate-400">Points / eBucks Balance (Optional)</span>
              <input
                type="number"
                min="0"
                value={pointsBalance}
                onChange={(e) => setPointsBalance(e.target.value)}
                placeholder="e.g. 4200"
                className="w-full min-h-[46px] px-3 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm text-white font-mono-num focus:outline-none focus:border-blue-500"
              />
            </label>

            <label className="space-y-1.5">
              <span className="text-xs text-slate-400">Points Expiry Date (Optional)</span>
              <input
                type="date"
                value={pointsExpiryDate}
                onChange={(e) => setPointsExpiryDate(e.target.value)}
                className="w-full min-h-[46px] px-3 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm text-white font-mono-num focus:outline-none focus:border-blue-500"
              />
            </label>
          </div>

          <button
            type="submit"
            className="min-h-[48px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors"
          >
            Save Card Offline
          </button>
        </form>
      )}

      {/* Cards Grid */}
      {cards.length === 0 ? (
        <section className="bg-[#131B2E] border border-slate-800/90 rounded-2xl p-8 text-center space-y-3">
          <CreditCard className="w-10 h-10 text-blue-400 mx-auto" />
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-white">No Loyalty Cards Saved Yet</h2>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              Add your Checkers Xtra Savings, Pick n Pay Smart Shopper, Clicks ClubCard, Dis-Chem,
              or Makro mCard numbers to scan offline at the till.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddForm(true)}
            className="min-h-[46px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>Add First Card</span>
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {cards.map((card) => {
            const info = RETAILERS[card.retailerId];
            const daysLeft = getDaysUntilExpiry(card.pointsExpiryDate);

            return (
              <article
                key={card.id}
                className="bg-[#131B2E] border border-slate-800/90 rounded-2xl p-4 space-y-3 flex flex-col justify-between"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs text-slate-400">
                      {info.loyaltyProgramName} · {card.holderName}
                    </div>
                    <h2 className="text-base font-bold text-white flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: info.brandColor }}
                      />
                      <span>{info.name}</span>
                    </h2>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setFullscreenCard(card)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[#0B0F17] border border-slate-700 text-slate-200 hover:text-white"
                      aria-label={`Expand ${info.name} barcode`}
                    >
                      <Maximize2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCard(card.id)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-red-400"
                      aria-label={`Remove ${info.name} card`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setFullscreenCard(card)}
                  className="w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-xl"
                >
                  <BarcodeSvg
                    cardNumber={card.cardNumber}
                    format={card.barcodeFormat}
                    height={72}
                  />
                </button>

                {(card.pointsBalance !== undefined || daysLeft !== null) && (
                  <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-800/80 font-mono-num">
                    <span className="text-emerald-400">
                      {card.pointsBalance !== undefined
                        ? `${card.pointsBalance.toLocaleString('en-ZA')} pts`
                        : ''}
                    </span>
                    {daysLeft !== null && (
                      <span
                        className={`flex items-center gap-1 ${
                          daysLeft <= 14 ? 'text-amber-400' : 'text-slate-400'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5" />
                        {daysLeft <= 0
                          ? 'Points expired'
                          : `Expires in ${daysLeft}d (${formatDateZa(
                              card.pointsExpiryDate!
                            )})`}
                      </span>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Fullscreen Till Scanner-Gun Modal */}
      {fullscreenCard && (
        <div
          className={`fixed inset-0 z-50 flex items-center justify-center p-4 ${
            boostScreen ? 'bg-white text-slate-950' : 'bg-[#0B0F17]/95 text-white'
          }`}
          role="dialog"
          aria-modal="true"
          aria-label="Scanner barcode presentation"
        >
          <div className="w-full max-w-md space-y-5 text-center">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setBoostScreen((prev) => !prev)}
                className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${
                  boostScreen
                    ? 'bg-slate-100 border-slate-300 text-slate-900'
                    : 'bg-[#131B2E] border-slate-700 text-slate-200'
                }`}
              >
                <Sun className="w-4 h-4 text-amber-500" />
                <span>{boostScreen ? 'High-Contrast Boost ON' : 'Boost Contrast'}</span>
              </button>

              <button
                type="button"
                onClick={() => setFullscreenCard(null)}
                className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl ${
                  boostScreen
                    ? 'bg-slate-200 text-slate-900'
                    : 'bg-slate-800 text-white'
                }`}
                aria-label="Close barcode modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <div className="text-sm font-medium opacity-75">
                {RETAILERS[fullscreenCard.retailerId].loyaltyProgramName}
              </div>
              <h2 className="text-2xl font-bold">
                {RETAILERS[fullscreenCard.retailerId].name}
              </h2>
            </div>

            <div className="border border-slate-300 rounded-2xl p-2 bg-white shadow-lg">
              <BarcodeSvg
                cardNumber={fullscreenCard.cardNumber}
                format={fullscreenCard.barcodeFormat}
                height={130}
              />
            </div>

            <p className="text-xs opacity-75">
              Hold phone 15 cm from the till scanner gun. Increase device brightness if under
              bright store lights.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
