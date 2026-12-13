import type { IncomingMessage, ServerResponse } from 'http';
import { writeAppLog } from '../lib/geminiService';

type VercelRequest = IncomingMessage & { body?: unknown };
type VercelResponse = ServerResponse & {
  status: (code: number) => VercelResponse;
  json: (data: unknown) => void;
};

export default function handler(req: VercelRequest, res: VercelResponse) {
  writeAppLog('INFO', 'api.health', { method: req.method });
  res.status(200).json({
    ok: true,
    runtime: process.env.VERCEL ? 'vercel' : 'node',
    geminiConfigured: Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    ),
    timestamp: new Date().toISOString(),
  });
}
