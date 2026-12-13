import type { IncomingMessage, ServerResponse } from 'http';
import {
  generateAnalyticsInsights,
  writeAppLog,
  type AnalyticsInsightInput,
} from '../../lib/geminiService';

type VercelRequest = IncomingMessage & { body?: unknown };
type VercelResponse = ServerResponse & {
  status: (code: number) => VercelResponse;
  json: (data: unknown) => void;
};

async function readBody(req: VercelRequest): Promise<AnalyticsInsightInput> {
  if (req.body && typeof req.body === 'object') {
    return req.body as AnalyticsInsightInput;
  }
  if (typeof req.body === 'string') {
    return JSON.parse(req.body) as AnalyticsInsightInput;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? (JSON.parse(raw) as AnalyticsInsightInput) : {};
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  try {
    const body = await readBody(req);
    const result = await generateAnalyticsInsights(body);
    res.status(200).json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to generate AI insight.';
    writeAppLog('ERROR', 'api.gemini.analytics_insight.error', { message });
    res.status(500).json({ error: message });
  }
}
