import fs from 'fs';
import path from 'path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

export type LogLevel = 'INFO' | 'WARN' | 'ERROR';

export function writeAppLog(
  level: LogLevel,
  event: string,
  meta?: Record<string, unknown>
): void {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    event,
    ...(meta ? { meta } : {}),
  };
  const line = JSON.stringify(entry);
  if (level === 'ERROR') {
    console.error(line);
  } else {
    console.log(line);
  }

  // Write local file log when running in a writable Node environment (skipped safely on read-only serverless)
  if (!process.env.VERCEL) {
    try {
      const logDir = path.resolve(process.cwd(), 'logs');
      if (!fs.existsSync(logDir)) {
        fs.mkdirSync(logDir, { recursive: true });
      }
      fs.appendFileSync(path.join(logDir, 'waitzero.log'), `${line}\n`, 'utf8');
    } catch {
      // Ignore filesystem write errors in read-only runtimes
    }
  }
}

const DEFAULT_GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in environment variables.');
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

export interface VerifyScreenshotInput {
  imageBase64?: string;
  mimeType?: string;
  expectedAmount?: number;
  transactionId?: string;
  receiverNumber?: string;
  paymentMethod?: string;
  todayDate?: string;
}

export async function verifyPaymentScreenshot(input: VerifyScreenshotInput) {
  const {
    imageBase64,
    mimeType,
    expectedAmount,
    transactionId,
    receiverNumber,
    paymentMethod,
    todayDate,
  } = input;

  if (!imageBase64 || !mimeType || !expectedAmount || !transactionId || !receiverNumber) {
    const err = new Error('Missing required verification fields or screenshot image.');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
  const ai = getGeminiClient();

  const prompt = `You are WaitZero's payment screenshot verification engine for Pakistani mobile wallets (${paymentMethod || 'Easypaisa/JazzCash'}).
Analyze the attached payment receipt/screenshot carefully and evaluate 5 exact checks against the customer's submitted booking payment details:
- Expected Advance Amount: Rs. ${expectedAmount}
- Expected Transaction ID (TID): ${transactionId}
- Expected Receiver Number: ${receiverNumber}
- Payment Method: ${paymentMethod || 'Easypaisa/JazzCash'}
- Today's Date: ${todayDate || new Date().toISOString().slice(0, 10)}

Be accurate and clear:
1. amountMatches: Check if Rs. ${expectedAmount} (with or without commas, e.g. ${expectedAmount.toLocaleString()} or ${expectedAmount}) appears as the transferred/sent amount.
2. transactionIdFound: Check if Transaction ID "${transactionId}" appears in the screenshot.
3. dateCheck: Check if the date on the receipt matches today (${todayDate}) or is a valid recent transaction date.
4. receiverCheck: Check if the receiver account/mobile number matches "${receiverNumber}" (ignoring dashes/spaces or +92 prefix).
5. authenticityCheck: Check if the screenshot looks like an authentic mobile wallet/banking confirmation screen without obvious tampering or editing.

Return strict JSON matching the schema. Explain clearly in each check's detail field what was found in the image.`;

  const response = await ai.models.generateContent({
    model: DEFAULT_GEMINI_MODEL,
    contents: {
      parts: [
        {
          inlineData: {
            mimeType,
            data: cleanBase64,
          },
        },
        { text: prompt },
      ],
    },
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          amountMatches: {
            type: Type.OBJECT,
            properties: {
              passed: { type: Type.BOOLEAN },
              foundValue: { type: Type.STRING },
              detail: { type: Type.STRING },
            },
            required: ['passed', 'foundValue', 'detail'],
          },
          transactionIdFound: {
            type: Type.OBJECT,
            properties: {
              passed: { type: Type.BOOLEAN },
              foundValue: { type: Type.STRING },
              detail: { type: Type.STRING },
            },
            required: ['passed', 'foundValue', 'detail'],
          },
          dateCheck: {
            type: Type.OBJECT,
            properties: {
              passed: { type: Type.BOOLEAN },
              detail: { type: Type.STRING },
            },
            required: ['passed', 'detail'],
          },
          receiverCheck: {
            type: Type.OBJECT,
            properties: {
              passed: { type: Type.BOOLEAN },
              detail: { type: Type.STRING },
            },
            required: ['passed', 'detail'],
          },
          authenticityCheck: {
            type: Type.OBJECT,
            properties: {
              passed: { type: Type.BOOLEAN },
              detail: { type: Type.STRING },
            },
            required: ['passed', 'detail'],
          },
          confidence: { type: Type.NUMBER },
          summary: { type: Type.STRING },
        },
        required: [
          'amountMatches',
          'transactionIdFound',
          'dateCheck',
          'receiverCheck',
          'authenticityCheck',
          'confidence',
          'summary',
        ],
      },
    },
  });

  const parsed = JSON.parse(response.text || '{}');
  const allPassed =
    Boolean(parsed.amountMatches?.passed) &&
    Boolean(parsed.transactionIdFound?.passed) &&
    Boolean(parsed.dateCheck?.passed) &&
    Boolean(parsed.receiverCheck?.passed) &&
    Boolean(parsed.authenticityCheck?.passed);

  const result = {
    ...parsed,
    overallStatus: allPassed ? 'Verified' : 'Failed',
  };

  writeAppLog('INFO', 'gemini.verify_screenshot', {
    paymentMethod,
    expectedAmount,
    overallStatus: result.overallStatus,
    confidence: parsed.confidence,
  });

  return result;
}

export interface AnalyticsInsightInput {
  restaurantName?: string;
  city?: string;
  totalBookings?: number;
  totalRevenue?: number;
  noShowRate?: number;
  topItems?: Array<{ name: string; count: number }>;
  peakHour?: string;
}

export async function generateAnalyticsInsights(input: AnalyticsInsightInput) {
  const { restaurantName, city, totalBookings, totalRevenue, noShowRate, topItems, peakHour } =
    input;
  const ai = getGeminiClient();

  const response = await ai.models.generateContent({
    model: DEFAULT_GEMINI_MODEL,
    contents: `You are an operations analyst for "${restaurantName || 'Restaurant'}" in ${city || 'Pakistan'} on WaitZero.
Real metrics:
- Total Bookings: ${totalBookings ?? 0}
- Total Revenue: Rs. ${totalRevenue ?? 0}
- No-Show / Cancellation Rate: ${noShowRate ?? 0}%
- Top Ordered Items: ${JSON.stringify(topItems || [])}
- Peak Hour: ${peakHour || 'N/A'}

Provide 3 concise, practical operational insights for the restaurant owner in plain English (max 2 sentences each).`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          insights: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ['insights'],
      },
    },
  });

  const parsed = JSON.parse(response.text || '{"insights":[]}');
  writeAppLog('INFO', 'gemini.analytics_insight', {
    restaurantName,
    totalBookings,
  });
  return parsed;
}

export interface PrepEstimateInput {
  items?: Array<{ name: string; qty: number }>;
}

export async function estimateKitchenPrepTime(input: PrepEstimateInput) {
  const { items } = input;
  if (!items || !items.length) {
    const err = new Error('No items provided.');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: DEFAULT_GEMINI_MODEL,
    contents: `Estimate realistic Pakistani restaurant kitchen prep time in minutes for each dish in this pre-order:
${items.map((i) => `- ${i.qty}x ${i.name}`).join('\n')}
Guidelines: Biryani ~15 mins, Karahi ~25 mins, BBQ Platter ~35 mins, Kabab ~20 mins, Naan/Bread ~5 mins, Drinks/Desserts ~5 mins. Return per-item minutes and total parallel kitchen prep time.`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          perItemMinutes: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                minutes: { type: Type.NUMBER },
              },
              required: ['name', 'minutes'],
            },
          },
          totalMinutes: { type: Type.NUMBER },
        },
        required: ['perItemMinutes', 'totalMinutes'],
      },
    },
  });

  const parsed = JSON.parse(response.text || '{}');
  writeAppLog('INFO', 'gemini.prep_estimate', {
    itemCount: items.length,
    totalMinutes: parsed.totalMinutes,
  });
  return parsed;
}
