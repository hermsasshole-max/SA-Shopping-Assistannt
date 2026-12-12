import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileText,
  History,
  ImagePlus,
  Loader2,
  Save,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { ReceiptScannerAgent } from '../services/aiAgents';
import {
  capturePhotoWithCapacitor,
  isNativeCapacitor,
} from '../services/capacitorBridge';
import type {
  PriceHistoryEntry,
  ScannedReceipt,
  StapleItem,
  UserSettings,
} from '../types';
import { formatDateZa, formatZar } from '../utils/formatters';

interface ReceiptScannerViewProps {
  receipts: ScannedReceipt[];
  priceHistory: PriceHistoryEntry[];
  allStaples: StapleItem[];
  settings: UserSettings;
  onSaveReceipt: (receipt: ScannedReceipt, newEntries: PriceHistoryEntry[]) => void;
}

const SAMPLE_SLIP_TEXT = `CHECKERS HYPER CENTURION
ALBANY SUP BROWN BREAD 600G    18.99
CLOVER FC MILK 2L              39.99
TASTIC RICE 2KG                44.99
SUNFOIL OIL 750ML              36.99
KOO BAKED BEANS 410G           15.99
XTRA SAVINGS DISCOUNT          -14.50
TOTAL                         142.45`;

export function ReceiptScannerView({
  receipts,
  priceHistory,
  allStaples,
  settings,
  onSaveReceipt,
}: ReceiptScannerViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [rawText, setRawText] = useState('');
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [draftReceipt, setDraftReceipt] = useState<ScannedReceipt | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const processImageBase64 = async (base64: string, mimeType: string, previewUrl: string) => {
    setPreviewImage(previewUrl);
    setErrorMsg(null);
    setSavedNotice(false);
    setAnalyzing(true);
    try {
      const parsed = await ReceiptScannerAgent.analyzeReceipt({
        imageBase64: base64,
        mimeType,
        priceHistory,
        baselineStaples: allStaples,
        settings,
      });
      setDraftReceipt(parsed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not scan till slip.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleCameraSnap = async () => {
    setErrorMsg(null);
    if (isNativeCapacitor()) {
      try {
        const photo = await capturePhotoWithCapacitor();
        if (photo) {
          await processImageBase64(photo.base64, photo.mimeType, photo.previewUrl);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Camera capture cancelled.');
      }
      return;
    }
    cameraInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const commaIdx = dataUrl.indexOf(',');
      const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      processImageBase64(base64, file.type || 'image/jpeg', dataUrl);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAnalyzeText = async (textOverride?: string) => {
    const textToParse = (textOverride ?? rawText).trim();
    if (!textToParse) {
      setErrorMsg('Paste till-slip lines or snap a receipt photo first.');
      return;
    }
    setErrorMsg(null);
    setSavedNotice(false);
    setAnalyzing(true);
    try {
      const parsed = await ReceiptScannerAgent.analyzeReceipt({
        rawReceiptText: textToParse,
        priceHistory,
        baselineStaples: allStaples,
        settings,
      });
      setDraftReceipt(parsed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to parse till slip.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveDraft = () => {
    if (!draftReceipt) return;
    const entries: PriceHistoryEntry[] = draftReceipt.items.map((item, idx) => {
      const weight = Math.max(1, item.weightOrVolumeGrams);
      const pricePer100 = Math.round(((item.unitPriceZar / weight) * 100) * 100) / 100;
      return {
        id: `ph-${Date.now()}-${idx}`,
        normalizedName: item.normalizedGenericName,
        brand: item.brand,
        storeName: draftReceipt.storeName,
        branchSuburb: draftReceipt.branchSuburb,
        date: draftReceipt.date,
        unitWeightGrams: weight,
        unitPriceZar: item.unitPriceZar,
        pricePer100,
        promoDiscountZar: item.promoDiscountZar,
        source: 'receipt',
      };
    });
    onSaveReceipt(draftReceipt, entries);
    setSavedNotice(true);
    setDraftReceipt(null);
    setPreviewImage(null);
    setRawText('');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT COLUMN: Scanner & Shrinkflation Results */}
      <div className="lg:col-span-7 space-y-5">
        <section className="bg-[#131B2E] border border-slate-800/90 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              Till-Slip Shrinkflation Auditor
            </h1>
            <p className="text-sm text-slate-300">
              Snap a Checkers, PnP, Shoprite, Woolies, or SPAR receipt to catch hidden pack-size cuts
              and price creep per 100g/ml.
            </p>
          </div>

          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handleFileChange}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleCameraSnap}
              disabled={analyzing}
              className="min-h-[52px] px-4 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <Camera className="w-5 h-5" />
              <span>Snap Till Slip</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={analyzing}
              className="min-h-[52px] px-4 py-3 rounded-xl bg-[#0B0F17] hover:bg-slate-800 border border-slate-700 disabled:opacity-50 text-slate-100 font-medium text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <ImagePlus className="w-5 h-5 text-blue-400" />
              <span>Upload Slip Photo</span>
            </button>
          </div>

          {/* Offline Text Parser Fallback */}
          <div className="pt-2 border-t border-slate-800/80 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="till-slip-text"
                className="text-xs font-medium text-slate-300 flex items-center gap-1.5"
              >
                <FileText className="w-3.5 h-3.5 text-emerald-400" />
                <span>Paste Till-Slip Text (Works 100% Offline)</span>
              </label>
              <button
                type="button"
                onClick={() => setRawText(SAMPLE_SLIP_TEXT)}
                className="text-xs text-blue-400 hover:text-blue-300 font-medium min-h-[32px] px-2"
              >
                Load Example Slip
              </button>
            </div>
            <textarea
              id="till-slip-text"
              rows={4}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Paste receipt lines e.g. ALBANY SUP BROWN BREAD 600G 18.99"
              className="w-full p-3 rounded-xl bg-[#0B0F17] border border-slate-700 text-xs sm:text-sm text-white font-mono-num placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
            <button
              type="button"
              onClick={() => handleAnalyzeText()}
              disabled={analyzing || !rawText.trim()}
              className="min-h-[46px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-sm font-semibold transition-colors"
            >
              Audit Pasted Slip
            </button>
          </div>

          {analyzing && (
            <div className="p-4 rounded-xl bg-[#0B0F17] border border-blue-500/30 flex items-center gap-3 text-sm text-blue-200">
              <Loader2 className="w-5 h-5 animate-spin text-blue-400 shrink-0" />
              <span>Auditing line items and comparing pack weights against price history...</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/40 text-xs sm:text-sm text-amber-200 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {savedNotice && (
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/40 text-sm text-emerald-200 flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400" />
              <span>Receipt and unit-price benchmarks saved to local IndexedDB.</span>
            </div>
          )}
        </section>

        {/* Parsed Draft Review */}
        {draftReceipt && (
          <section className="bg-[#131B2E] border border-slate-800/90 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-xs text-slate-400 font-mono-num">
                  {draftReceipt.analysisMode === 'gemini-vision'
                    ? 'Gemini Vision OCR'
                    : 'Offline Slip Parser'}{' '}
                  · {formatDateZa(draftReceipt.date)}
                </div>
                <h2 className="text-lg font-bold text-white">
                  {draftReceipt.storeName} — {draftReceipt.branchSuburb}
                </h2>
              </div>
              <div className="text-right font-mono-num">
                <div className="text-lg font-bold text-white">
                  {formatZar(draftReceipt.totalPaid)}
                </div>
                {draftReceipt.loyaltySavingsTotal > 0 && (
                  <div className="text-xs text-emerald-400">
                    Loyalty saved {formatZar(draftReceipt.loyaltySavingsTotal)}
                  </div>
                )}
              </div>
            </div>

            {previewImage && (
              <img
                src={previewImage}
                alt="Scanned till slip preview"
                className="max-h-48 rounded-xl border border-slate-800 object-contain bg-[#0B0F17]"
              />
            )}

            {/* Shrinkflation & Price Creep Alerts */}
            {draftReceipt.shrinkflationAlerts.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-amber-300">
                  Shrinkflation &amp; Price Creep Findings
                </h3>
                <div className="space-y-2">
                  {draftReceipt.shrinkflationAlerts.map((alert, idx) => (
                    <div
                      key={idx}
                      className={`p-3 rounded-xl border text-xs sm:text-sm flex items-start gap-2.5 ${
                        alert.type === 'good_deal'
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                          : 'bg-amber-500/10 border-amber-500/35 text-amber-200'
                      }`}
                    >
                      {alert.type === 'good_deal' ? (
                        <TrendingDown className="w-4 h-4 shrink-0 text-emerald-400 mt-0.5" />
                      ) : (
                        <TrendingUp className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
                      )}
                      <div>
                        <div className="font-semibold">{alert.itemName}</div>
                        <div className="opacity-90">{alert.message}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Line Items Table */}
            <div className="divide-y divide-slate-800/80 border-t border-slate-800/80">
              {draftReceipt.items.map((item, idx) => {
                const per100 = (item.unitPriceZar / Math.max(1, item.weightOrVolumeGrams)) * 100;
                return (
                  <div
                    key={idx}
                    className="py-2.5 flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="text-slate-100 font-medium truncate">
                        {item.quantity}x {item.itemName}
                      </div>
                      <div className="text-xs text-slate-400 font-mono-num">
                        {item.weightOrVolumeGrams}g/ml · {formatZar(per100)} per 100g/ml
                      </div>
                    </div>
                    <div className="text-right font-mono-num text-white shrink-0">
                      {formatZar(item.unitPriceZar * item.quantity)}
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleSaveDraft}
              className="w-full min-h-[48px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <Save className="w-4 h-4" />
              <span>Save to Local Price Tracker</span>
            </button>
          </section>
        )}
      </div>

      {/* RIGHT COLUMN: Local Price History & Saved Receipts */}
      <div className="lg:col-span-5 space-y-5">
        <section className="bg-[#131B2E] border border-slate-800/90 rounded-2xl p-5 space-y-3">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <History className="w-4 h-4 text-blue-400" />
            <span>Tracked Unit Prices ({priceHistory.length})</span>
          </h2>
          {priceHistory.length === 0 ? (
            <p className="text-sm text-slate-400 py-4">
              No till slips saved yet. Audit a slip on the left to build your suburb price history.
            </p>
          ) : (
            <div className="divide-y divide-slate-800/80 max-h-80 overflow-y-auto pr-1">
              {priceHistory.slice(0, 20).map((entry) => (
                <div
                  key={entry.id}
                  className="py-2.5 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <div className="text-slate-100 font-medium truncate">
                      {entry.normalizedName}
                    </div>
                    <div className="text-xs text-slate-400 font-mono-num">
                      {entry.storeName} · {entry.unitWeightGrams}g/ml · {formatDateZa(entry.date)}
                    </div>
                  </div>
                  <div className="text-right font-mono-num shrink-0">
                    <div className="text-white font-semibold">
                      {formatZar(entry.unitPriceZar)}
                    </div>
                    <div className="text-xs text-slate-400">
                      {formatZar(entry.pricePer100)}/100g
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-[#131B2E] border border-slate-800/90 rounded-2xl p-5 space-y-3">
          <h2 className="text-base font-semibold text-white">
            Saved Receipts ({receipts.length})
          </h2>
          {receipts.length === 0 ? (
            <p className="text-sm text-slate-400">Your audited slips will appear here offline.</p>
          ) : (
            <div className="divide-y divide-slate-800/80 max-h-64 overflow-y-auto pr-1">
              {receipts.map((rcpt) => (
                <div
                  key={rcpt.id}
                  className="py-2.5 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <div className="text-slate-100 font-medium truncate">
                      {rcpt.storeName}
                    </div>
                    <div className="text-xs text-slate-400 font-mono-num">
                      {formatDateZa(rcpt.date)} · {rcpt.items.length} items ·{' '}
                      {rcpt.shrinkflationAlerts.length} alerts
                    </div>
                  </div>
                  <div className="text-right font-mono-num text-emerald-400 font-semibold shrink-0">
                    {formatZar(rcpt.totalPaid)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
