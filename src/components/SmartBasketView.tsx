import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Fuel,
  Minus,
  Plus,
  Search,
  Share2,
  ShoppingBasket,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { RETAILERS } from '../data/saStaples';
import { BasketOptimizerAgent } from '../services/aiAgents';
import { shareShoppingListText } from '../services/capacitorBridge';
import type {
  BasketItem,
  GroceryRetailerId,
  StapleCategory,
  StapleItem,
  UserSettings,
} from '../types';
import { formatZar } from '../utils/formatters';

interface SmartBasketViewProps {
  basket: BasketItem[];
  allStaples: StapleItem[];
  settings: UserSettings;
  onUpdateBasket: (next: BasketItem[]) => void;
  onAddCustomStaple: (item: StapleItem) => void;
}

const CATEGORIES: Array<'All' | StapleCategory> = [
  'All',
  'Pantry',
  'Dairy & Eggs',
  'Bakery & Meat',
  'Beverages',
  'Cleaning & Care',
];

export function SmartBasketView({
  basket,
  allStaples,
  settings,
  onUpdateBasket,
  onAddCustomStaple,
}: SmartBasketViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<'All' | StapleCategory>('All');
  const [selectedStore, setSelectedStore] = useState<GroceryRetailerId | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [aiAdvice, setAiAdvice] = useState<{
    headline: string;
    detail: string;
    tips: string[];
  } | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);

  // Custom item quick-add state
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customUnit, setCustomUnit] = useState('500g');
  const [customPrice, setCustomPrice] = useState('34.99');

  const optimization = useMemo(
    () => BasketOptimizerAgent.optimizeDeterministic(basket, allStaples, settings),
    [basket, allStaples, settings]
  );

  const filteredStaples = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allStaples.filter((item) => {
      const matchCat = category === 'All' || item.category === category;
      const matchSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.brand.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [allStaples, searchQuery, category]);

  const basketQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of basket) {
      map.set(b.stapleId, b.quantity);
    }
    return map;
  }, [basket]);

  const adjustQuantity = (staple: StapleItem, delta: number) => {
    const existing = basket.find((b) => b.stapleId === staple.id);
    if (!existing && delta > 0) {
      onUpdateBasket([
        ...basket,
        {
          id: `b-${staple.id}-${Date.now()}`,
          stapleId: staple.id,
          name: staple.name,
          unitLabel: staple.unitLabel,
          unitWeightGrams: staple.unitWeightGrams,
          quantity: 1,
          checked: false,
        },
      ]);
      return;
    }
    if (!existing) return;

    const nextQty = existing.quantity + delta;
    if (nextQty <= 0) {
      onUpdateBasket(basket.filter((b) => b.stapleId !== staple.id));
    } else {
      onUpdateBasket(
        basket.map((b) => (b.stapleId === staple.id ? { ...b, quantity: nextQty } : b))
      );
    }
  };

  const toggleChecked = (id: string) => {
    onUpdateBasket(
      basket.map((b) => (b.id === id ? { ...b, checked: !b.checked } : b))
    );
  };

  const handleShareWhatsApp = async () => {
    if (basket.length === 0) return;
    const winner = optimization.singleStoreWinner;
    const lines = [
      `*RandSense SA Grocery List*`,
      `Best Store: *${winner.retailerName}* (${formatZar(winner.effectiveGroceryTotal)} + ${formatZar(
        winner.roundTripPetrolCost
      )} fuel)`,
      '',
      ...basket.map(
        (b) => `${b.checked ? '[x]' : '[ ]'} ${b.quantity}x ${b.name}`
      ),
    ];
    const text = lines.join('\n');
    const mode = await shareShoppingListText('RandSense SA Shopping List', text);
    if (mode === 'whatsapp') {
      window.location.href = `https://wa.me/?text=${encodeURIComponent(text)}`;
    } else if (mode === 'clipboard') {
      setShareFeedback('List copied for WhatsApp');
      setTimeout(() => setShareFeedback(null), 2600);
    } else {
      setShareFeedback('Shared list');
      setTimeout(() => setShareFeedback(null), 2200);
    }
  };

  const handleRequestAiTips = async () => {
    setLoadingAi(true);
    try {
      const tips = await BasketOptimizerAgent.getAiStrategicTips(optimization, settings);
      setAiAdvice(tips);
    } finally {
      setLoadingAi(false);
    }
  };

  const handleCreateCustomItem = (e: React.FormEvent) => {
    e.preventDefault();
    const price = Math.max(1, parseFloat(customPrice) || 29.99);
    const cleanName = customName.trim();
    if (!cleanName) return;

    const newStaple: StapleItem = {
      id: `custom-${Date.now()}`,
      name: cleanName,
      brand: 'Custom Item',
      category: 'Pantry',
      unitLabel: customUnit.trim() || '1 unit',
      unitWeightGrams: 500,
      isCustom: true,
      prices: {
        checkers: { shelfPrice: price, loyaltyPrice: Math.round(price * 0.92 * 100) / 100 },
        shoprite: { shelfPrice: Math.round(price * 0.96 * 100) / 100 },
        pnp: { shelfPrice: Math.round(price * 1.02 * 100) / 100, loyaltyPrice: Math.round(price * 0.94 * 100) / 100 },
        woolworths: { shelfPrice: Math.round(price * 1.15 * 100) / 100 },
        spar: { shelfPrice: Math.round(price * 1.01 * 100) / 100 },
        makro: { shelfPrice: Math.round(price * 0.93 * 100) / 100 },
      },
    };
    onAddCustomStaple(newStaple);
    onUpdateBasket([
      ...basket,
      {
        id: `b-${newStaple.id}`,
        stapleId: newStaple.id,
        name: newStaple.name,
        unitLabel: newStaple.unitLabel,
        unitWeightGrams: newStaple.unitWeightGrams,
        quantity: 1,
        checked: false,
      },
    ]);
    setCustomName('');
    setShowCustomForm(false);
  };

  const winner = optimization.singleStoreWinner;
  const activeCount = basket.reduce((sum, b) => sum + b.quantity, 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT COLUMN: Verdict + Store Comparison Matrix */}
      <div className="lg:col-span-7 space-y-5">
        {/* Dominant Focal Anchor: Basket & Petrol Arbitrage Verdict */}
        <section className="bg-[#131B2E] border border-slate-800/90 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1 max-w-xl">
              <div className="text-xs text-slate-400 flex items-center gap-2 font-mono-num">
                <span>{activeCount} items in trolley</span>
                <span aria-hidden="true">·</span>
                <span>Petrol {formatZar(settings.petrolPriceZarPerL)}/L</span>
                <span aria-hidden="true">·</span>
                <span>{settings.fuelConsumptionLPer100Km} L/100km</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight text-balance">
                {optimization.verdictTitle}
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed">
                {optimization.verdictDetail}
              </p>
            </div>

            <div className="text-right shrink-0">
              <div className="text-xs text-slate-400">Net Total incl. Fuel</div>
              <div className="text-2xl sm:text-3xl font-bold text-emerald-400 font-mono-num">
                {formatZar(winner.netTotalWithPetrol)}
              </div>
              {winner.loyaltySavings > 0 && (
                <div className="text-xs text-emerald-300 font-mono-num mt-0.5">
                  Saved {formatZar(winner.loyaltySavings)} via {winner.loyaltyProgramName}
                </div>
              )}
            </div>
          </div>

          {/* Petrol Arbitrage Warning / Split Strategy Banner */}
          {basket.length > 1 && optimization.splitStrategy.grossGrocerySavingsVsWinner > 0 && (
            <div
              className={`rounded-xl px-4 py-3 border flex items-start gap-3 ${
                optimization.splitStrategy.worthSplitting
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
              }`}
            >
              {optimization.splitStrategy.worthSplitting ? (
                <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400 mt-0.5" />
              ) : (
                <AlertTriangle className="w-5 h-5 shrink-0 text-amber-400 mt-0.5" />
              )}
              <div className="text-xs sm:text-sm space-y-1">
                <div className="font-semibold">
                  {optimization.splitStrategy.worthSplitting
                    ? `Split Strategy Pays Off: +${formatZar(
                        optimization.splitStrategy.netSavingsVsSingleWinner
                      )} Net Profit`
                    : `Fuel Break-Even Alert: Split loses ${formatZar(
                        Math.abs(optimization.splitStrategy.netSavingsVsSingleWinner)
                      )}`}
                </div>
                <div className="text-slate-300 font-mono-num">
                  Till savings across {RETAILERS[optimization.splitStrategy.primaryStore].shortName}{' '}
                  + {RETAILERS[optimization.splitStrategy.secondaryStore].shortName}:{' '}
                  {formatZar(optimization.splitStrategy.grossGrocerySavingsVsWinner)} · Extra petrol:{' '}
                  {formatZar(optimization.splitStrategy.extraRoundTripPetrolCost)}
                </div>
              </div>
            </div>
          )}

          {/* Action Row */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleShareWhatsApp}
              disabled={basket.length === 0}
              className="min-h-[48px] px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <Share2 className="w-4 h-4" />
              <span>{shareFeedback || 'Share WhatsApp List'}</span>
            </button>

            <button
              type="button"
              onClick={handleRequestAiTips}
              disabled={loadingAi || basket.length === 0}
              className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#0B0F17] hover:bg-slate-800 border border-slate-700 disabled:opacity-40 text-slate-200 text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-4 h-4 text-blue-400" />
              <span>{loadingAi ? 'Analyzing...' : 'Smart Basket Tips'}</span>
            </button>
          </div>

          {aiAdvice && (
            <div className="pt-3 border-t border-slate-800/80 space-y-2">
              <div className="text-sm font-semibold text-blue-300">{aiAdvice.headline}</div>
              <p className="text-xs text-slate-300 leading-relaxed">{aiAdvice.detail}</p>
              <ul className="space-y-1 text-xs text-slate-300 list-disc pl-4">
                {aiAdvice.tips.map((tip, i) => (
                  <li key={i}>{tip}</li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Store Comparison List */}
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-base font-semibold text-white">
              SA Retailer Comparison (After Fuel)
            </h2>
            <span className="text-xs text-slate-400">Tap store to inspect</span>
          </div>

          <div className="bg-[#131B2E] border border-slate-800/90 rounded-2xl divide-y divide-slate-800/80 overflow-hidden">
            {optimization.storeBreakdowns.map((store, index) => {
              const isWinner = index === 0 && basket.length > 0;
              const isSelected = selectedStore === store.retailerId;
              const diffFromWinner =
                store.netTotalWithPetrol - winner.netTotalWithPetrol;

              return (
                <div key={store.retailerId}>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedStore(isSelected ? null : store.retailerId)
                    }
                    className={`w-full min-h-[64px] px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors ${
                      isWinner
                        ? 'bg-emerald-500/[0.06] hover:bg-emerald-500/10'
                        : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: RETAILERS[store.retailerId].brandColor }}
                        />
                        <span className="font-semibold text-sm sm:text-base text-white truncate">
                          {store.retailerName}
                        </span>
                        {isWinner && (
                          <span className="text-xs font-semibold text-emerald-400">
                            · Best Net Value
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400 font-mono-num flex flex-wrap items-center gap-x-2">
                        <span>Trolley {formatZar(store.effectiveGroceryTotal)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Fuel className="w-3 h-3 text-slate-500" />
                          {formatZar(store.roundTripPetrolCost)} ({store.distanceKm} km)
                        </span>
                        {store.loyaltySavings > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-emerald-400">
                              -{formatZar(store.loyaltySavings)} {store.loyaltyProgramName}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div
                        className={`text-base font-bold font-mono-num ${
                          isWinner ? 'text-emerald-400' : 'text-white'
                        }`}
                      >
                        {formatZar(store.netTotalWithPetrol)}
                      </div>
                      {!isWinner && basket.length > 0 && (
                        <div className="text-xs text-amber-400 font-mono-num">
                          +{formatZar(diffFromWinner)}
                        </div>
                      )}
                    </div>
                  </button>

                  {isSelected && basket.length > 0 && (
                    <div className="px-4 py-3 bg-[#0B0F17]/70 border-t border-slate-800/70 text-xs text-slate-300 flex flex-wrap items-center justify-between gap-2 font-mono-num">
                      <span>Shelf price: {formatZar(store.shelfTotal)}</span>
                      <span>
                        Loyalty card ({store.loyaltyProgramName}):{' '}
                        {store.hasLoyaltyCard ? 'Active' : 'Inactive in Settings'}
                      </span>
                      <span>Round-trip distance: {(store.distanceKm * 2).toFixed(1)} km</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* RIGHT COLUMN: Active Trolley & SA Staples Catalog */}
      <div className="lg:col-span-5 space-y-5">
        {/* Active Trolley Checklist */}
        <section className="bg-[#131B2E] border border-slate-800/90 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <ShoppingBasket className="w-4 h-4 text-blue-400" />
              <span>Your Trolley ({activeCount})</span>
            </h2>
            {basket.length > 0 && (
              <button
                type="button"
                onClick={() => onUpdateBasket([])}
                className="min-h-[36px] px-2.5 rounded-lg text-xs text-slate-400 hover:text-red-300 hover:bg-red-500/10 flex items-center gap-1 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>

          {basket.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-400">
              Your trolley is empty. Tap + on any South African staple below to compare stores.
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80 max-h-72 overflow-y-auto pr-1">
              {basket.map((item) => {
                const staple = allStaples.find((s) => s.id === item.stapleId);
                return (
                  <div
                    key={item.id}
                    className="py-2.5 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => toggleChecked(item.id)}
                      className="min-h-[44px] flex-1 text-left flex items-center gap-3 min-w-0"
                    >
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          item.checked
                            ? 'bg-emerald-500 border-emerald-500 text-slate-950'
                            : 'border-slate-600 bg-[#0B0F17]'
                        }`}
                      >
                        {item.checked && <CheckCircle2 className="w-3.5 h-3.5" />}
                      </span>
                      <span
                        className={`text-sm truncate ${
                          item.checked ? 'line-through text-slate-500' : 'text-slate-100'
                        }`}
                      >
                        {item.name}
                      </span>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => staple && adjustQuantity(staple, -1)}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[#0B0F17] border border-slate-700 text-slate-300 hover:text-white"
                        aria-label={`Remove one ${item.name}`}
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-7 text-center text-sm font-mono-num text-white">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => staple && adjustQuantity(staple, 1)}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[#0B0F17] border border-slate-700 text-slate-300 hover:text-white"
                        aria-label={`Add one ${item.name}`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Quick-Add SA Staples Catalog */}
        <section className="bg-[#131B2E] border border-slate-800/90 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-white">SA Staples Quick-Add</h2>
            <button
              type="button"
              onClick={() => setShowCustomForm((prev) => !prev)}
              className="min-h-[38px] px-3 rounded-lg bg-[#0B0F17] border border-slate-700 text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
            >
              {showCustomForm ? 'Close Form' : '+ Custom Item'}
            </button>
          </div>

          {showCustomForm && (
            <form
              onSubmit={handleCreateCustomItem}
              className="p-3 rounded-xl bg-[#0B0F17] border border-slate-700 space-y-2.5"
            >
              <input
                type="text"
                required
                placeholder="Item name (e.g. Cremora 750g)"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-lg bg-[#131B2E] border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Size (e.g. 750g)"
                  value={customUnit}
                  onChange={(e) => setCustomUnit(e.target.value)}
                  className="min-h-[42px] px-3 rounded-lg bg-[#131B2E] border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
                />
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  placeholder="Est. Price (R)"
                  value={customPrice}
                  onChange={(e) => setCustomPrice(e.target.value)}
                  className="min-h-[42px] px-3 rounded-lg bg-[#131B2E] border border-slate-700 text-sm text-white font-mono-num focus:outline-none focus:border-blue-500"
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold"
              >
                Save &amp; Add to Trolley
              </button>
            </form>
          )}

          {/* Search */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search milk, maize, Ricoffy, Omo..."
              className="w-full min-h-[44px] pl-10 pr-3 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          {/* Category Filter Bar */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  category === cat
                    ? 'bg-blue-600 text-white'
                    : 'bg-[#0B0F17] text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Staples List */}
          <div className="divide-y divide-slate-800/80 max-h-[420px] overflow-y-auto pr-1">
            {filteredStaples.map((staple) => {
              const qty = basketQtyMap.get(staple.id) ?? 0;
              const winnerPrice =
                staple.prices[winner.retailerId].loyaltyPrice ??
                staple.prices[winner.retailerId].shelfPrice;

              return (
                <div
                  key={staple.id}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-100 truncate">
                      {staple.name}
                    </div>
                    <div className="text-xs text-slate-400 font-mono-num">
                      {staple.brand} · {formatZar(winnerPrice)} at {winner.retailerName}
                    </div>
                  </div>

                  {qty === 0 ? (
                    <button
                      type="button"
                      onClick={() => adjustQuantity(staple, 1)}
                      className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-blue-600/15 hover:bg-blue-600/25 border border-blue-500/40 text-blue-300 text-xs font-semibold flex items-center justify-center gap-1 shrink-0 transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => adjustQuantity(staple, -1)}
                        className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-[#0B0F17] border border-slate-700 text-slate-200"
                        aria-label={`Decrease ${staple.name}`}
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-7 text-center text-sm font-semibold font-mono-num text-emerald-400">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustQuantity(staple, 1)}
                        className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300"
                        aria-label={`Increase ${staple.name}`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
