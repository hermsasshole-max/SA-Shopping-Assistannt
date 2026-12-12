import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bolt,
  CheckCircle2,
  PlusCircle,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { SA_MUNICIPAL_TARIFFS } from '../data/saMunicipalTariffs';
import { TariffStrategistAgent } from '../services/aiAgents';
import {
  getActiveMunicipalityTariff,
  getCurrentMonthKwhPurchased,
  simulateElectricityPurchase,
} from '../services/calculators';
import type {
  ElectricityPurchaseLog,
  MunicipalityId,
  TariffBlock,
  UserSettings,
} from '../types';
import { formatDateZa, formatZar } from '../utils/formatters';

interface PrepaidPowerViewProps {
  settings: UserSettings;
  logs: ElectricityPurchaseLog[];
  onUpdateSettings: (next: UserSettings) => void;
  onAddLog: (log: ElectricityPurchaseLog) => void;
  onDeleteLog: (id: string) => void;
}

const MUNICIPALITY_OPTIONS: Array<{ id: MunicipalityId; label: string }> = [
  { id: 'tshwane', label: 'City of Tshwane' },
  { id: 'joburg', label: 'City of Joburg (City Power)' },
  { id: 'capetown', label: 'City of Cape Town' },
  { id: 'ethekwini', label: 'eThekwini (Durban)' },
  { id: 'ekurhuleni', label: 'City of Ekurhuleni' },
  { id: 'custom', label: 'Custom Municipal Blocks' },
];

export function PrepaidPowerView({
  settings,
  logs,
  onUpdateSettings,
  onAddLog,
  onDeleteLog,
}: PrepaidPowerViewProps) {
  const loggedMonthKwh = useMemo(() => getCurrentMonthKwhPurchased(logs), [logs]);
  const [manualPriorKwhOverride, setManualPriorKwhOverride] = useState<number | null>(
    null
  );
  const kwhUsedSoFar = manualPriorKwhOverride ?? loggedMonthKwh;

  const [purchaseZar, setPurchaseZar] = useState<number>(600);
  const [aiAdvice, setAiAdvice] = useState<{
    headline: string;
    detail: string;
    savingTips: string[];
  } | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);

  const activeTariff = useMemo(
    () => getActiveMunicipalityTariff(settings),
    [settings]
  );

  const simulation = useMemo(
    () => simulateElectricityPurchase(activeTariff, kwhUsedSoFar, purchaseZar),
    [activeTariff, kwhUsedSoFar, purchaseZar]
  );

  const updateCustomBlock = (
    blockIndex: number,
    field: 'maxKwh' | 'rateInclVat',
    rawVal: string
  ) => {
    const updated: TariffBlock[] = settings.customTariffBlocks.map((b, idx) => {
      if (idx !== blockIndex) return b;
      if (field === 'rateInclVat') {
        const rateIncl = Math.max(0.5, parseFloat(rawVal) || 0.5);
        return {
          ...b,
          rateInclVat: Math.round(rateIncl * 100) / 100,
          rateExclVat: Math.round((rateIncl / 1.15) * 100) / 100,
        };
      }
      const nextMax = rawVal.trim() === '' ? null : Math.max(b.minKwh + 10, parseInt(rawVal, 10) || b.minKwh + 50);
      return {
        ...b,
        maxKwh: nextMax,
        label:
          nextMax === null
            ? `Block ${b.blockNumber} (>${b.minKwh} kWh)`
            : `Block ${b.blockNumber} (${b.minKwh === 0 ? 0 : b.minKwh + 1}–${nextMax} kWh)`,
      };
    });

    // Keep consecutive minKwh aligned
    for (let i = 1; i < updated.length; i++) {
      const prevMax = updated[i - 1].maxKwh;
      if (prevMax !== null) {
        updated[i] = {
          ...updated[i],
          minKwh: prevMax,
          label:
            updated[i].maxKwh === null
              ? `Block ${updated[i].blockNumber} (>${prevMax} kWh)`
              : `Block ${updated[i].blockNumber} (${prevMax + 1}–${updated[i].maxKwh} kWh)`,
        };
      }
    }

    onUpdateSettings({ ...settings, customTariffBlocks: updated });
  };

  const handleLogPurchase = () => {
    const newLog: ElectricityPurchaseLog = {
      id: `pwr-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      municipalityId: settings.municipalityId,
      amountZar: purchaseZar,
      kwhReceived: simulation.kwhReceived,
      effectiveRatePerKwh: simulation.effectiveRateInclVat,
    };
    onAddLog(newLog);
    setManualPriorKwhOverride(null);
  };

  const handleAskTariffAi = async () => {
    setLoadingAi(true);
    try {
      const advice = await TariffStrategistAgent.getAdvice(
        simulation,
        activeTariff.name,
        kwhUsedSoFar,
        settings
      );
      setAiAdvice(advice);
    } finally {
      setLoadingAi(false);
    }
  };

  const maxBlockCeiling =
    activeTariff.blocks[activeTariff.blocks.length - 2]?.maxKwh ?? 650;
  const gaugeScaleMax = Math.max(850, maxBlockCeiling + 200);
  const usedPct = Math.min(100, (kwhUsedSoFar / gaugeScaleMax) * 100);
  const addedPct = Math.min(100 - usedPct, (simulation.kwhReceived / gaugeScaleMax) * 100);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT COLUMN: Simulator & IBT Gauge */}
      <div className="lg:col-span-7 space-y-5">
        <section className="bg-[#131B2E] border border-slate-800/90 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs text-slate-400 font-mono-num">
                {activeTariff.region} · 15% VAT included
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                Prepaid Power &amp; IBT Tariff Stretcher
              </h1>
            </div>

            <div className="text-right">
              <div className="text-xs text-slate-400">Token Yield</div>
              <div className="text-2xl sm:text-3xl font-bold text-emerald-400 font-mono-num">
                {simulation.kwhReceived.toFixed(1)} kWh
              </div>
              <div className="text-xs text-slate-400 font-mono-num">
                Eff. {formatZar(simulation.effectiveRateInclVat)}/kWh
              </div>
            </div>
          </div>

          {/* Municipality & Month-to-date Usage */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs text-slate-400">Municipality Tariff</span>
              <select
                value={settings.municipalityId}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    municipalityId: e.target.value as MunicipalityId,
                  })
                }
                className="w-full min-h-[46px] px-3 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
              >
                {MUNICIPALITY_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>kWh Bought This Month</span>
                {manualPriorKwhOverride !== null && (
                  <button
                    type="button"
                    onClick={() => setManualPriorKwhOverride(null)}
                    className="text-blue-400 hover:text-blue-300"
                  >
                    Sync Logs ({loggedMonthKwh})
                  </button>
                )}
              </div>
              <input
                type="number"
                min="0"
                max="3000"
                step="10"
                value={kwhUsedSoFar}
                onChange={(e) =>
                  setManualPriorKwhOverride(Math.max(0, parseFloat(e.target.value) || 0))
                }
                className="w-full min-h-[46px] px-3 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm text-white font-mono-num focus:outline-none focus:border-blue-500"
              />
            </label>
          </div>

          {/* Rand Slider */}
          <div className="space-y-3 bg-[#0B0F17] p-4 rounded-xl border border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-slate-200">
                Purchase Amount (ZAR)
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="50"
                  max="5000"
                  step="50"
                  value={purchaseZar}
                  onChange={(e) =>
                    setPurchaseZar(Math.max(50, Math.min(5000, Number(e.target.value) || 50)))
                  }
                  aria-label="Purchase amount in Rand"
                  className="w-28 min-h-[40px] px-2.5 rounded-lg bg-[#131B2E] border border-slate-700 text-right text-base font-bold text-white font-mono-num"
                />
              </div>
            </div>
            <input
              type="range"
              min="100"
              max="3000"
              step="50"
              value={Math.min(3000, purchaseZar)}
              onChange={(e) => setPurchaseZar(Number(e.target.value))}
              className="w-full accent-blue-500 h-2 bg-slate-800 rounded-lg cursor-pointer"
              aria-label="Simulate prepaid purchase amount"
            />
            <div className="flex justify-between text-[11px] text-slate-500 font-mono-num">
              <span>R100</span>
              <span>R750</span>
              <span>R1 500</span>
              <span>R2 250</span>
              <span>R3 000</span>
            </div>
          </div>

          {/* Visual IBT Block Meter */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 font-medium">
                Monthly IBT Block Position
              </span>
              <span className="text-slate-400 font-mono-num">
                {kwhUsedSoFar.toFixed(0)} → {(kwhUsedSoFar + simulation.kwhReceived).toFixed(0)} kWh
              </span>
            </div>
            <div className="h-4 w-full rounded-full bg-[#0B0F17] border border-slate-800 overflow-hidden flex">
              <div
                className="h-full bg-blue-500 transition-all duration-200"
                style={{ width: `${usedPct}%` }}
                title={`Already bought: ${kwhUsedSoFar} kWh`}
              />
              <div
                className={`h-full transition-all duration-200 ${
                  simulation.crossesTariffCliff ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
                style={{ width: `${addedPct}%` }}
                title={`Simulated purchase: +${simulation.kwhReceived} kWh`}
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              {activeTariff.blocks.map((block) => {
                const isCurrent =
                  simulation.startingBlock.blockNumber === block.blockNumber;
                return (
                  <div
                    key={block.blockNumber}
                    className={`p-2.5 rounded-xl border text-xs ${
                      isCurrent
                        ? 'bg-blue-500/15 border-blue-500/50 text-white'
                        : 'bg-[#0B0F17] border-slate-800/80 text-slate-400'
                    }`}
                  >
                    <div className="font-semibold truncate">
                      Block {block.blockNumber}
                    </div>
                    <div className="text-[11px] font-mono-num">
                      {block.maxKwh === null
                        ? `>${block.minKwh} kWh`
                        : `${block.minKwh}–${block.maxKwh} kWh`}
                    </div>
                    <div className="text-emerald-400 font-semibold font-mono-num mt-0.5">
                      {formatZar(block.rateInclVat)}/kWh
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Tariff Cliff Alert */}
          <div
            className={`p-4 rounded-xl border flex items-start gap-3 ${
              simulation.crossesTariffCliff
                ? 'bg-amber-500/10 border-amber-500/40 text-amber-200'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
            }`}
          >
            {simulation.crossesTariffCliff ? (
              <AlertTriangle className="w-5 h-5 shrink-0 text-amber-400 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400 mt-0.5" />
            )}
            <div className="space-y-1 text-xs sm:text-sm">
              <div className="font-semibold">{simulation.advisorHeadline}</div>
              <div className="text-slate-300 leading-relaxed">
                {simulation.advisorDetail}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleLogPurchase}
              className="min-h-[48px] px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold flex items-center gap-2 transition-colors"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Log {formatZar(purchaseZar, false)} Purchase</span>
            </button>

            <button
              type="button"
              onClick={handleAskTariffAi}
              disabled={loadingAi}
              className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#0B0F17] hover:bg-slate-800 border border-slate-700 text-slate-200 text-sm font-medium flex items-center gap-2 transition-colors"
            >
              <Sparkles className="w-4 h-4 text-blue-400" />
              <span>{loadingAi ? 'Advising...' : 'Tariff Strategy Advice'}</span>
            </button>
          </div>

          {aiAdvice && (
            <div className="pt-3 border-t border-slate-800/80 space-y-2">
              <div className="text-sm font-semibold text-blue-300">{aiAdvice.headline}</div>
              <p className="text-xs text-slate-300 leading-relaxed">{aiAdvice.detail}</p>
              <ul className="space-y-1 text-xs text-slate-300 list-disc pl-4">
                {aiAdvice.savingTips.map((tip, idx) => (
                  <li key={idx}>{tip}</li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Custom Municipal Block Editor */}
        {settings.municipalityId === 'custom' && (
          <section className="bg-[#131B2E] border border-slate-800/90 rounded-2xl p-5 space-y-3">
            <h2 className="text-base font-semibold text-white">
              Custom Municipal IBT Blocks (Incl. 15% VAT)
            </h2>
            <div className="space-y-2.5">
              {settings.customTariffBlocks.map((b, idx) => (
                <div
                  key={b.blockNumber}
                  className="grid grid-cols-3 gap-2 items-center bg-[#0B0F17] p-3 rounded-xl border border-slate-800"
                >
                  <div className="text-xs font-medium text-slate-300">
                    Block {b.blockNumber} (from {b.minKwh} kWh)
                  </div>
                  <label className="text-xs text-slate-400">
                    <span>Max kWh</span>
                    <input
                      type="number"
                      placeholder="∞"
                      value={b.maxKwh ?? ''}
                      disabled={idx === settings.customTariffBlocks.length - 1}
                      onChange={(e) => updateCustomBlock(idx, 'maxKwh', e.target.value)}
                      className="mt-1 w-full min-h-[38px] px-2 rounded-lg bg-[#131B2E] border border-slate-700 text-white font-mono-num disabled:opacity-40"
                    />
                  </label>
                  <label className="text-xs text-slate-400">
                    <span>R / kWh</span>
                    <input
                      type="number"
                      step="0.05"
                      value={b.rateInclVat}
                      onChange={(e) =>
                        updateCustomBlock(idx, 'rateInclVat', e.target.value)
                      }
                      className="mt-1 w-full min-h-[38px] px-2 rounded-lg bg-[#131B2E] border border-slate-700 text-white font-mono-num"
                    />
                  </label>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* RIGHT COLUMN: Block Split Breakdown & Monthly Purchase Log */}
      <div className="lg:col-span-5 space-y-5">
        <section className="bg-[#131B2E] border border-slate-800/90 rounded-2xl p-5 space-y-3">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <Bolt className="w-4 h-4 text-amber-400" />
            <span>Simulated Token Breakdown</span>
          </h2>
          <div className="divide-y divide-slate-800/80">
            {simulation.blockBreakdown.map((part, idx) => (
              <div
                key={idx}
                className="py-2.5 flex items-center justify-between gap-2 text-sm"
              >
                <div>
                  <div className="text-slate-100 font-medium">{part.blockLabel}</div>
                  <div className="text-xs text-slate-400 font-mono-num">
                    {formatZar(part.rateInclVat)}/kWh incl. VAT
                  </div>
                </div>
                <div className="text-right font-mono-num">
                  <div className="text-emerald-400 font-semibold">
                    {part.kwh.toFixed(1)} kWh
                  </div>
                  <div className="text-xs text-slate-400">{formatZar(part.costZar)}</div>
                </div>
              </div>
            ))}
          </div>
          {simulation.waitUntilFirstSavingsKwh > 0 && (
            <div className="pt-2 border-t border-slate-800 text-xs text-slate-300">
              Waiting until the 1st resets you to Block 1, earning{' '}
              <span className="text-emerald-400 font-semibold font-mono-num">
                +{simulation.waitUntilFirstSavingsKwh.toFixed(1)} extra kWh
              </span>{' '}
              for the same {formatZar(purchaseZar, false)}.
            </div>
          )}
        </section>

        <section className="bg-[#131B2E] border border-slate-800/90 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">
              Prepaid Purchase Log ({logs.length})
            </h2>
            <span className="text-xs text-slate-400 font-mono-num">
              This month: {loggedMonthKwh.toFixed(1)} kWh
            </span>
          </div>
          {logs.length === 0 ? (
            <p className="text-sm text-slate-400 py-3">
              No electricity tokens logged yet. Tap &ldquo;Log Purchase&rdquo; to track your
              monthly IBT bracket automatically.
            </p>
          ) : (
            <div className="divide-y divide-slate-800/80 max-h-72 overflow-y-auto pr-1">
              {logs.map((log) => {
                const muniName =
                  log.municipalityId === 'custom'
                    ? 'Custom'
                    : SA_MUNICIPAL_TARIFFS[log.municipalityId].name;
                return (
                  <div
                    key={log.id}
                    className="py-2.5 flex items-center justify-between gap-2 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="text-slate-100 font-medium truncate">
                        {formatZar(log.amountZar)} → {log.kwhReceived.toFixed(1)} kWh
                      </div>
                      <div className="text-xs text-slate-400 font-mono-num">
                        {muniName} · {formatDateZa(log.date)} ·{' '}
                        {formatZar(log.effectiveRatePerKwh)}/kWh
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteLog(log.id)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-red-400"
                      aria-label="Delete purchase log"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
