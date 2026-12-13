import type { IncomingMessage, ServerResponse } from 'http';
import {
  estimateKitchenPrepTime,
  writeAppLog,
  type PrepEstimateInput,
} from '../../lib/geminiService';

type VercelRequest = IncomingMessage & { body?: unknown };
type VercelResponse = ServerResponse & {
  status: (code: number) => VercelResponse;
  json: (data: unknown) => void;
};

async function readBody(req: VercelRequest): Promise<PrepEstimateInput> {
  if (req.body && typeof req.body === 'object') {
    return req.body as PrepEstimateInput;
  }
  if (typeof req.body === 'string') {
    return JSON.parse(req.body) as PrepEstimateInput;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? (JSON.parse(raw) as PrepEstimateInput) : {};
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  try {
    const body = await readBody(req);
    const result = await estimateKitchenPrepTime(body);
    res.status(200).json(result);
  } catch (err: unknown) {
    const statusCode =
      typeof err === 'object' && err !== null && 'statusCode' in err
        ? Number((err as { statusCode?: number }).statusCode) || 500
        : 500;
    const message = err instanceof Error ? err.message : 'Failed to estimate prep time.';
    writeAppLog('ERROR', 'api.gemini.prep_estimate.error', { message });
    res.status(statusCode).json({ error: message });
  }
}
