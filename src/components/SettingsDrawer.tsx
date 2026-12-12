import { useState } from 'react';
import {
  Car,
  Check,
  Eye,
  EyeOff,
  Fuel,
  KeyRound,
  ShieldAlert,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { GROCERY_RETAILERS, RETAILERS } from '../data/saStaples';
import type { GroceryRetailerId, RetailerId, UserSettings } from '../types';

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  settings: UserSettings;
  onUpdateSettings: (next: UserSettings) => void;
  onClearUserData: () => Promise<void>;
  counts: {
    basket: number;
    receipts: number;
    priceHistory: number;
    loyaltyCards: number;
    electricityLogs: number;
  };
}

export function SettingsDrawer({
  open,
  onClose,
  settings,
  onUpdateSettings,
  onClearUserData,
  counts,
}: SettingsDrawerProps) {
  const [showKey, setShowKey] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [clearing, setClearing] = useState(false);

  if (!open) return null;

  const toggleLoyalty = (id: RetailerId) => {
    const exists = settings.activeLoyaltyPrograms.includes(id);
    const next = exists
      ? settings.activeLoyaltyPrograms.filter((item) => item !== id)
      : [...settings.activeLoyaltyPrograms, id];
    onUpdateSettings({ ...settings, activeLoyaltyPrograms: next });
  };

  const updateDistance = (id: GroceryRetailerId, val: number) => {
    onUpdateSettings({
      ...settings,
      storeDistancesKm: {
        ...settings.storeDistancesKm,
        [id]: Number.isFinite(val) && val >= 0 ? val : 0,
      },
    });
  };

  const handleConfirmClear = async () => {
    setClearing(true);
    try {
      await onClearUserData();
      setConfirmReset(false);
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm">
      <div
        className="w-full max-w-md bg-[#0B0F17] border-l border-slate-800 h-full flex flex-col shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label="RandSense SA Settings"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800/90">
          <div>
            <h2 className="text-lg font-semibold text-white">App &amp; Fuel Settings</h2>
            <p className="text-xs text-slate-400">
              Stored offline on-device · Zero cloud lock-in
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/70 transition-colors"
            aria-label="Close settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {/* Petrol & Vehicle Economics */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
              <Car className="w-4 h-4 text-blue-400" />
              <span>Petrol Break-Even Parameters</span>
            </div>
            <div className="grid grid-cols-2 gap-3 bg-[#131B2E] p-4 rounded-2xl border border-slate-800/80">
              <label className="block space-y-1.5">
                <span className="text-xs text-slate-400 flex items-center gap-1">
                  <Fuel className="w-3.5 h-3.5 text-amber-400" />
                  Petrol (R / Litre)
                </span>
                <input
                  type="number"
                  step="0.05"
                  min="5"
                  max="60"
                  value={settings.petrolPriceZarPerL}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      petrolPriceZarPerL: Math.max(1, parseFloat(e.target.value) || 0),
                    })
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm text-white font-mono-num focus:outline-none focus:border-blue-500"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs text-slate-400">Consumption (L/100km)</span>
                <input
                  type="number"
                  step="0.1"
                  min="2"
                  max="25"
                  value={settings.fuelConsumptionLPer100Km}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      fuelConsumptionLPer100Km: Math.max(1, parseFloat(e.target.value) || 0),
                    })
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm text-white font-mono-num focus:outline-none focus:border-blue-500"
                />
              </label>
            </div>
          </section>

          {/* Store Distances */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-200">
              One-Way Store Distances (km)
            </h3>
            <div className="bg-[#131B2E] rounded-2xl border border-slate-800/80 divide-y divide-slate-800/70">
              {GROCERY_RETAILERS.map((id) => {
                const store = RETAILERS[id];
                return (
                  <div
                    key={id}
                    className="flex items-center justify-between px-4 py-2.5 gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-100 truncate">
                        {store.name}
                      </p>
                      <p className="text-xs text-slate-400">
                        Round trip: {(settings.storeDistancesKm[id] * 2).toFixed(1)} km
                      </p>
                    </div>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="150"
                      value={settings.storeDistancesKm[id]}
                      onChange={(e) => updateDistance(id, parseFloat(e.target.value) || 0)}
                      aria-label={`${store.name} distance in km`}
                      className="w-24 min-h-[42px] px-3 rounded-xl bg-[#0B0F17] border border-slate-700 text-right text-sm text-white font-mono-num focus:outline-none focus:border-blue-500"
                    />
                  </div>
                );
              })}
            </div>
          </section>

          {/* Active Loyalty Cards */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-200">
              Active Loyalty Discounts in Basket Math
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {GROCERY_RETAILERS.map((id) => {
                const store = RETAILERS[id];
                const active = settings.activeLoyaltyPrograms.includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => toggleLoyalty(id)}
                    className={`min-h-[48px] px-3 py-2 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 ${
                      active
                        ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                        : 'bg-[#131B2E] border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{store.shortName}</div>
                      <div className="text-[11px] opacity-80 truncate">
                        {store.loyaltyProgramName}
                      </div>
                    </div>
                    {active && <Check className="w-4 h-4 shrink-0 text-emerald-400" />}
                  </button>
                );
              })}
            </div>
          </section>

          {/* AI & Offline Mode */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
              <KeyRound className="w-4 h-4 text-blue-400" />
              <span>AI Mode &amp; Local API Key (BYOK)</span>
            </div>
            <div className="bg-[#131B2E] p-4 rounded-2xl border border-slate-800/80 space-y-4">
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    ...settings,
                    offlineOnlyMode: !settings.offlineOnlyMode,
                  })
                }
                className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                  settings.offlineOnlyMode
                    ? 'bg-amber-500/15 border-amber-500/50 text-amber-200'
                    : 'bg-[#0B0F17] border-slate-700 text-slate-200'
                }`}
              >
                <span className="flex items-center gap-2 text-sm font-medium">
                  <WifiOff className="w-4 h-4" />
                  100% Deterministic Offline Mode
                </span>
                <span className="text-xs font-semibold">
                  {settings.offlineOnlyMode ? 'ON' : 'OFF'}
                </span>
              </button>

              <div className="space-y-1.5">
                <label className="text-xs text-slate-400 block">
                  Optional Personal Gemini API Key (for Android APK receipt photo OCR)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={settings.geminiApiKey}
                    onChange={(e) =>
                      onUpdateSettings({ ...settings, geminiApiKey: e.target.value })
                    }
                    placeholder="AIza... (stored only on this device)"
                    className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm text-white font-mono-num focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((prev) => !prev)}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#0B0F17] border border-slate-700 text-slate-400 hover:text-white"
                    aria-label={showKey ? 'Hide API key' : 'Show API key'}
                  >
                    {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Leave blank to run offline math &amp; text parsing, or use the built-in preview
                  proxy when online.
                </p>
              </div>
            </div>
          </section>

          {/* Local Storage & Clear Data */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-200">On-Device Storage</h3>
            <div className="bg-[#131B2E] p-4 rounded-2xl border border-slate-800/80 space-y-3">
              <div className="text-xs text-slate-400 flex flex-wrap gap-x-2 gap-y-1 font-mono-num">
                <span>{counts.basket} basket items</span>
                <span aria-hidden="true">·</span>
                <span>{counts.receipts} slips</span>
                <span aria-hidden="true">·</span>
                <span>{counts.priceHistory} price logs</span>
                <span aria-hidden="true">·</span>
                <span>{counts.loyaltyCards} cards</span>
                <span aria-hidden="true">·</span>
                <span>{counts.electricityLogs} power logs</span>
              </div>

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="w-full min-h-[48px] px-4 rounded-xl border border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20 text-sm font-medium flex items-center justify-center gap-2 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  Clear User Data
                </button>
              ) : (
                <div className="space-y-2 pt-1">
                  <div className="flex items-start gap-2 text-xs text-amber-300">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      This deletes your shopping list, scanned receipts, loyalty cards, and power
                      logs. Baseline SA staples &amp; tariffs remain intact.
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="min-h-[44px] rounded-xl bg-slate-800 text-slate-200 text-sm font-medium"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={clearing}
                      onClick={handleConfirmClear}
                      className="min-h-[44px] rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold"
                    >
                      {clearing ? 'Clearing...' : 'Confirm Reset'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
