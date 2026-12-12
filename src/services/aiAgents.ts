import type {
  BasketItem,
  BasketOptimizationResult,
  ElectricitySimulationResult,
  PriceHistoryEntry,
  ScannedReceipt,
  ScannedReceiptItem,
  StapleItem,
  UserSettings,
} from '../types';
import {
  auditReceiptShrinkflation,
  optimizeBasketOffline,
} from './calculators';

const GEMINI_MODEL = 'gemini-2.5-flash';

function resolveClientApiKey(settings: UserSettings): string {
  const userKey = settings.geminiApiKey?.trim();
  if (userKey) return userKey;
  const envKey = import.meta.env.VITE_GEMINI_API_KEY;
  return typeof envKey === 'string' ? envKey.trim() : '';
}

function canUseOnlineAi(settings: UserSettings): boolean {
  if (settings.offlineOnlyMode) return false;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
  return true;
}

function isCapacitorNativeOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  const protocol = window.location.protocol;
  return protocol === 'capacitor:' || protocol === 'file:';
}

async function callDirectGeminiRest<T>(
  apiKey: string,
  systemInstruction: string,
  parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>,
  responseSchema: Record<string, unknown>
): Promise<T> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(
    apiKey
  )}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: 'user', parts }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 140)}`);
  }

  const json = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text ?? '{}';
  return JSON.parse(rawText.trim()) as T;
}

/**
 * Deterministic offline parser for pasted till-slip text or fallback when offline / no API key.
 */
function parseReceiptTextOffline(rawText: string): {
  storeName: string;
  branchSuburb: string;
  date: string;
  totalPaid: number;
  loyaltySavingsTotal: number;
  items: ScannedReceiptItem[];
} {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const joinedUpper = rawText.toUpperCase();
  let storeName = 'SA Supermarket';
  if (joinedUpper.includes('CHECKERS')) storeName = 'Checkers';
  else if (joinedUpper.includes('SHOPRITE')) storeName = 'Shoprite';
  else if (joinedUpper.includes('PICK N PAY') || joinedUpper.includes('PNP')) storeName = 'Pick n Pay';
  else if (joinedUpper.includes('WOOLWORTHS') || joinedUpper.includes('WOOLIES')) storeName = 'Woolworths';
  else if (joinedUpper.includes('SPAR')) storeName = 'SPAR';
  else if (joinedUpper.includes('MAKRO')) storeName = 'Makro';
  else if (joinedUpper.includes('FOOD LOVER')) storeName = "Food Lover's Market";

  const items: ScannedReceiptItem[] = [];
  let detectedTotal = 0;
  let loyaltySavingsTotal = 0;

  for (const line of lines) {
    const upper = line.toUpperCase();
    const priceMatch = line.match(/(\d+[.,]\d{2})\s*[A-Z#*]?$/);
    if (!priceMatch) continue;

    const amount = parseFloat(priceMatch[1].replace(',', '.'));
    if (!Number.isFinite(amount) || amount <= 0) continue;

    if (upper.includes('TOTAL') && !upper.includes('SUBTOTAL')) {
      detectedTotal = Math.max(detectedTotal, amount);
      continue;
    }
    if (upper.includes('SAVINGS') || upper.includes('XTRA') || upper.includes('DISCOUNT')) {
      loyaltySavingsTotal += amount;
      continue;
    }
    if (upper.includes('VAT') || upper.includes('CASH') || upper.includes('EFT') || upper.includes('CHANGE')) {
      continue;
    }

    const namePart = line.slice(0, priceMatch.index).trim();
    if (namePart.length < 3) continue;

    // Extract pack weight or volume (e.g. 700g, 2kg, 2L, 750ml, 18s)
    let weightOrVolumeGrams = 500;
    const kgMatch = namePart.match(/(\d+(?:[.,]\d+)?)\s*kg/i);
    const lMatch = namePart.match(/(\d+(?:[.,]\d+)?)\s*l\b/i);
    const gMatch = namePart.match(/(\d+(?:[.,]\d+)?)\s*g\b/i);
    const mlMatch = namePart.match(/(\d+(?:[.,]\d+)?)\s*ml\b/i);
    const packMatch = namePart.match(/(\d+)\s*(?:pk|s|rolls?)\b/i);

    if (kgMatch) weightOrVolumeGrams = Math.round(parseFloat(kgMatch[1].replace(',', '.')) * 1000);
    else if (lMatch) weightOrVolumeGrams = Math.round(parseFloat(lMatch[1].replace(',', '.')) * 1000);
    else if (gMatch) weightOrVolumeGrams = Math.round(parseFloat(gMatch[1].replace(',', '.')));
    else if (mlMatch) weightOrVolumeGrams = Math.round(parseFloat(mlMatch[1].replace(',', '.')));
    else if (packMatch) weightOrVolumeGrams = Math.round(parseInt(packMatch[1], 10) * 60);

    const qtyMatch = namePart.match(/^(\d+)\s*[xX*]\s+/);
    const quantity = qtyMatch ? Math.max(1, parseInt(qtyMatch[1], 10)) : 1;
    const cleanName = qtyMatch ? namePart.slice(qtyMatch[0].length).trim() : namePart;

    items.push({
      itemName: cleanName,
      normalizedGenericName: cleanName,
      brand: cleanName.split(/\s+/)[0] || 'Housebrand',
      weightOrVolumeGrams,
      quantity,
      unitPriceZar: Math.round((amount / quantity) * 100) / 100,
      promoDiscountZar: 0,
    });
  }

  const computedSum = items.reduce((s, i) => s + i.unitPriceZar * i.quantity, 0);

  return {
    storeName,
    branchSuburb: 'Local Branch',
    date: new Date().toISOString().slice(0, 10),
    totalPaid: detectedTotal > 0 ? detectedTotal : Math.round(computedSum * 100) / 100,
    loyaltySavingsTotal: Math.round(loyaltySavingsTotal * 100) / 100,
    items,
  };
}

/**
 * AGENT 1: Till-Slip OCR & Shrinkflation Auditor
 */
export const ReceiptScannerAgent = {
  async analyzeReceipt(params: {
    imageBase64?: string;
    mimeType?: string;
    rawReceiptText?: string;
    priceHistory: PriceHistoryEntry[];
    baselineStaples: StapleItem[];
    settings: UserSettings;
  }): Promise<ScannedReceipt> {
    const { imageBase64, mimeType, rawReceiptText, priceHistory, baselineStaples, settings } =
      params;

    type RawOcrResult = {
      storeName: string;
      branchSuburb: string;
      date: string;
      totalPaid: number;
      loyaltySavingsTotal: number;
      items: ScannedReceiptItem[];
    };

    let extracted: RawOcrResult | null = null;
    let analysisMode: ScannedReceipt['analysisMode'] = 'offline-parser';

    const clientKey = resolveClientApiKey(settings);

    if (canUseOnlineAi(settings)) {
      const schema = {
        type: 'OBJECT',
        properties: {
          storeName: { type: 'STRING' },
          branchSuburb: { type: 'STRING' },
          date: { type: 'STRING' },
          totalPaid: { type: 'NUMBER' },
          loyaltySavingsTotal: { type: 'NUMBER' },
          items: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                itemName: { type: 'STRING' },
                normalizedGenericName: { type: 'STRING' },
                brand: { type: 'STRING' },
                weightOrVolumeGrams: { type: 'NUMBER' },
                quantity: { type: 'NUMBER' },
                unitPriceZar: { type: 'NUMBER' },
                promoDiscountZar: { type: 'NUMBER' },
              },
              required: [
                'itemName',
                'normalizedGenericName',
                'brand',
                'weightOrVolumeGrams',
                'quantity',
                'unitPriceZar',
                'promoDiscountZar',
              ],
            },
          },
        },
        required: [
          'storeName',
          'branchSuburb',
          'date',
          'totalPaid',
          'loyaltySavingsTotal',
          'items',
        ],
      };

      if (clientKey) {
        try {
          const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
          if (imageBase64) {
            parts.push({
              inlineData: { mimeType: mimeType || 'image/jpeg', data: imageBase64 },
            });
          }
          parts.push({
            text: rawReceiptText
              ? `Parse this South African supermarket till slip text into structured line items:\n\n${rawReceiptText}`
              : 'Extract all South African supermarket till slip details and line items accurately. Normalize generic names and estimate pack size in grams or ml.',
          });
          extracted = await callDirectGeminiRest<RawOcrResult>(
            clientKey,
            'You are ReceiptScannerAgent for South African shoppers. Return strict JSON with ZAR prices and metric weights.',
            parts,
            schema
          );
          analysisMode = 'gemini-vision';
        } catch {
          // Fall through to server proxy or offline parser
        }
      }

      if (!extracted && !isCapacitorNativeOrigin()) {
        try {
          const res = await fetch('/api/ai/receipt-scan', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ imageBase64, mimeType, rawReceiptText }),
          });
          if (res.ok) {
            extracted = (await res.json()) as RawOcrResult;
            analysisMode = 'gemini-vision';
          }
        } catch {
          // Fall back to offline parser
        }
      }
    }

    if (!extracted) {
      if (rawReceiptText && rawReceiptText.trim().length > 0) {
        extracted = parseReceiptTextOffline(rawReceiptText);
        analysisMode = 'offline-parser';
      } else {
        throw new Error(
          'Offline photo OCR requires a Gemini API key in Settings (or paste till-slip text below for instant offline parsing).'
        );
      }
    }

    const normalizedItems: ScannedReceiptItem[] = (extracted.items || []).map((item) => ({
      itemName: item.itemName || 'Grocery Item',
      normalizedGenericName: item.normalizedGenericName || item.itemName || 'Grocery Item',
      brand: item.brand || 'Standard',
      weightOrVolumeGrams: Math.max(1, Number(item.weightOrVolumeGrams) || 500),
      quantity: Math.max(1, Number(item.quantity) || 1),
      unitPriceZar: Math.max(0, Number(item.unitPriceZar) || 0),
      promoDiscountZar: Math.max(0, Number(item.promoDiscountZar) || 0),
    }));

    const shrinkflationAlerts = auditReceiptShrinkflation(
      normalizedItems,
      priceHistory,
      baselineStaples
    );

    return {
      id: `rcpt-${Date.now()}`,
      storeName: extracted.storeName || 'SA Supermarket',
      branchSuburb: extracted.branchSuburb || 'Local Branch',
      date: extracted.date || new Date().toISOString().slice(0, 10),
      totalPaid: Number(extracted.totalPaid) || 0,
      loyaltySavingsTotal: Number(extracted.loyaltySavingsTotal) || 0,
      items: normalizedItems,
      shrinkflationAlerts,
      analysisMode,
      createdAt: new Date().toISOString(),
    };
  },
};

/**
 * AGENT 2: Cross-Store Basket & Petrol Arbitrage Optimizer
 */
export const BasketOptimizerAgent = {
  optimizeDeterministic(
    basket: BasketItem[],
    allStaples: StapleItem[],
    settings: UserSettings
  ): BasketOptimizationResult {
    return optimizeBasketOffline(basket, allStaples, settings);
  },

  async getAiStrategicTips(
    optimization: BasketOptimizationResult,
    settings: UserSettings
  ): Promise<{ headline: string; detail: string; tips: string[] }> {
    const offlineFallback = {
      headline: optimization.verdictTitle,
      detail: optimization.verdictDetail,
      tips: [
        `Your fuel burn is ${settings.fuelConsumptionLPer100Km} L/100km at R${settings.petrolPriceZarPerL.toFixed(
          2
        )}/L — only split stores when net grocery savings exceed R10 after round-trip petrol.`,
        optimization.singleStoreWinner.hasLoyaltyCard
          ? `Remember to scan your ${optimization.singleStoreWinner.loyaltyProgramName} barcode in the Loyalty Wallet tab before paying.`
          : `Activating ${optimization.singleStoreWinner.loyaltyProgramName} unlocks instant shelf promos at ${optimization.singleStoreWinner.retailerName}.`,
      ],
    };

    if (!canUseOnlineAi(settings)) {
      return offlineFallback;
    }

    const summaryPayload = {
      winner: optimization.singleStoreWinner,
      runnerUp: optimization.singleStoreRunnerUp,
      splitStrategy: {
        primary: optimization.splitStrategy.primaryStore,
        secondary: optimization.splitStrategy.secondaryStore,
        grossSavings: optimization.splitStrategy.grossGrocerySavingsVsWinner,
        extraFuel: optimization.splitStrategy.extraRoundTripPetrolCost,
        netSavings: optimization.splitStrategy.netSavingsVsSingleWinner,
        worthSplitting: optimization.splitStrategy.worthSplitting,
      },
    };

    const clientKey = resolveClientApiKey(settings);
    if (clientKey) {
      try {
        return await callDirectGeminiRest(
          clientKey,
          'You are BasketOptimizerAgent for South African households. Be concise, practical, and use ZAR.',
          [
            {
              text: `Summarize and advise on this SA basket optimization:\n${JSON.stringify(
                summaryPayload
              )}`,
            },
          ],
          {
            type: 'OBJECT',
            properties: {
              headline: { type: 'STRING' },
              detail: { type: 'STRING' },
              tips: { type: 'ARRAY', items: { type: 'STRING' } },
            },
            required: ['headline', 'detail', 'tips'],
          }
        );
      } catch {
        return offlineFallback;
      }
    }

    if (!isCapacitorNativeOrigin()) {
      try {
        const res = await fetch('/api/ai/basket-advise', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ summaryPayload }),
        });
        if (res.ok) {
          return (await res.json()) as {
            headline: string;
            detail: string;
            tips: string[];
          };
        }
      } catch {
        return offlineFallback;
      }
    }

    return offlineFallback;
  },
};

/**
 * AGENT 3: Municipal IBT Prepaid Electricity & Tariff Advisor
 */
export const TariffStrategistAgent = {
  async getAdvice(
    simulation: ElectricitySimulationResult,
    municipalityName: string,
    kwhUsedSoFar: number,
    settings: UserSettings
  ): Promise<{ headline: string; detail: string; savingTips: string[] }> {
    const offlineFallback = {
      headline: simulation.advisorHeadline,
      detail: simulation.advisorDetail,
      savingTips: [
        'Prepaid IBT counters reset at 00:00 on the 1st of every month — split large purchases across month-end.',
        'Dropping geyser thermostat from 65°C to 55°C or using a timer typically cuts 120–160 kWh/month (keeping you out of Block 3/4).',
      ],
    };

    if (!canUseOnlineAi(settings)) {
      return offlineFallback;
    }

    const tariffPayload = {
      municipalityName,
      dayOfMonth: new Date().getDate(),
      kwhUsedSoFar,
      purchaseZar: simulation.amountZar,
      kwhReceived: simulation.kwhReceived,
      startingBlock: simulation.startingBlock.label,
      endingBlock: simulation.endingBlock.label,
      maxOptimalSpendBeforeNextCliff: simulation.maxOptimalSpendBeforeNextCliff,
      waitUntilFirstSavingsKwh: simulation.waitUntilFirstSavingsKwh,
    };

    const clientKey = resolveClientApiKey(settings);
    if (clientKey) {
      try {
        return await callDirectGeminiRest(
          clientKey,
          'You are TariffStrategistAgent for South African municipal prepaid electricity users.',
          [
            {
              text: `Give concise IBT electricity purchasing advice for this SA household:\n${JSON.stringify(
                tariffPayload
              )}`,
            },
          ],
          {
            type: 'OBJECT',
            properties: {
              headline: { type: 'STRING' },
              detail: { type: 'STRING' },
              savingTips: { type: 'ARRAY', items: { type: 'STRING' } },
            },
            required: ['headline', 'detail', 'savingTips'],
          }
        );
      } catch {
        return offlineFallback;
      }
    }

    if (!isCapacitorNativeOrigin()) {
      try {
        const res = await fetch('/api/ai/tariff-advise', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tariffPayload }),
        });
        if (res.ok) {
          return (await res.json()) as {
            headline: string;
            detail: string;
            savingTips: string[];
          };
        }
      } catch {
        return offlineFallback;
      }
    }

    return offlineFallback;
  },
};
