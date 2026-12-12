import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_ID = 'gemini-2.5-flash';

function getServerAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      serverAiReady: Boolean(getServerAiClient()),
    });
  });

  app.post('/api/ai/receipt-scan', async (req, res) => {
    const ai = getServerAiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'SERVER_KEY_UNCONFIGURED',
        message: 'Server Gemini API key is not configured.',
      });
    }

    try {
      const { imageBase64, mimeType, rawReceiptText } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        rawReceiptText?: string;
      };

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

      if (imageBase64) {
        parts.push({
          inlineData: {
            mimeType: mimeType || 'image/jpeg',
            data: imageBase64,
          },
        });
      }

      parts.push({
        text: rawReceiptText
          ? `Parse this South African supermarket till slip text into structured line items:\n\n${rawReceiptText}`
          : 'Extract all South African supermarket till slip details and line items accurately. Normalize generic product names and estimate pack size in grams or millilitres (e.g. 700g bread -> 700, 2L milk -> 2000, 18 eggs -> 1080). Use ZAR amounts.',
      });

      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: { parts },
        config: {
          systemInstruction:
            'You are ReceiptScannerAgent for South African shoppers (Checkers, Shoprite, Pick n Pay, Woolworths, SPAR, Makro, Food Lover\'s Market). Extract exact till-slip totals, loyalty savings (Xtra Savings, Smart Shopper, WRewards), and every grocery line item in ZAR.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              storeName: { type: Type.STRING },
              branchSuburb: { type: Type.STRING },
              date: { type: Type.STRING },
              totalPaid: { type: Type.NUMBER },
              loyaltySavingsTotal: { type: Type.NUMBER },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    itemName: { type: Type.STRING },
                    normalizedGenericName: { type: Type.STRING },
                    brand: { type: Type.STRING },
                    weightOrVolumeGrams: { type: Type.NUMBER },
                    quantity: { type: Type.NUMBER },
                    unitPriceZar: { type: Type.NUMBER },
                    promoDiscountZar: { type: Type.NUMBER },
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
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json(parsed);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Receipt OCR failed';
      return res.status(500).json({ error: 'OCR_FAILED', message: msg });
    }
  });

  app.post('/api/ai/basket-advise', async (req, res) => {
    const ai = getServerAiClient();
    if (!ai) {
      return res.status(503).json({ error: 'SERVER_KEY_UNCONFIGURED' });
    }

    try {
      const { summaryPayload } = req.body as { summaryPayload: unknown };
      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: `Analyze this South African grocery basket and petrol arbitrage calculation and give a concise, practical 2-sentence verdict and 2 actionable South African shopping tips (e.g., combo deals, loyalty tiers, pack-size swaps).\n\nData:\n${JSON.stringify(
          summaryPayload
        )}`,
        config: {
          systemInstruction:
            'You are BasketOptimizerAgent for South African households. Be concise, practical, and strictly use ZAR and metric units.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: { type: Type.STRING },
              detail: { type: Type.STRING },
              tips: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['headline', 'detail', 'tips'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json(parsed);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Basket advisory failed';
      return res.status(500).json({ error: 'AI_FAILED', message: msg });
    }
  });

  app.post('/api/ai/tariff-advise', async (req, res) => {
    const ai = getServerAiClient();
    if (!ai) {
      return res.status(503).json({ error: 'SERVER_KEY_UNCONFIGURED' });
    }

    try {
      const { tariffPayload } = req.body as { tariffPayload: unknown };
      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: `Review this South African municipal Inclining Block Tariff (IBT) electricity purchase simulation and provide a sharp buying recommendation and 2 practical prepaid kWh-stretching tips for SA homes.\n\nSimulation:\n${JSON.stringify(
          tariffPayload
        )}`,
        config: {
          systemInstruction:
            'You are TariffStrategistAgent for South African municipal prepaid electricity users. Always reference exact ZAR and kWh figures.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: { type: Type.STRING },
              detail: { type: Type.STRING },
              savingTips: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['headline', 'detail', 'savingTips'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json(parsed);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Tariff advisory failed';
      return res.status(500).json({ error: 'AI_FAILED', message: msg });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RandSense SA server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
