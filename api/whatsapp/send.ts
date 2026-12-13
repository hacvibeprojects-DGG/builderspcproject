import type { IncomingMessage, ServerResponse } from 'http';
import { writeAppLog } from '../../lib/geminiService';
import { handleWhatsAppCloudAction, type WhatsAppApiRequest } from '../../lib/whatsappService';

type VercelRequest = IncomingMessage & { body?: unknown };
type VercelResponse = ServerResponse & {
  status: (code: number) => VercelResponse;
  json: (data: unknown) => void;
};

async function readBody(req: VercelRequest): Promise<WhatsAppApiRequest> {
  if (req.body && typeof req.body === 'object') {
    return req.body as WhatsAppApiRequest;
  }
  if (typeof req.body === 'string') {
    return JSON.parse(req.body) as WhatsAppApiRequest;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? (JSON.parse(raw) as WhatsAppApiRequest) : {};
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  try {
    const body = await readBody(req);
    const result = await handleWhatsAppCloudAction(body);
    res.status(result.ok ? 200 : 400).json(result);
  } catch (err: unknown) {
    const statusCode =
      typeof err === 'object' && err !== null && 'statusCode' in err
        ? Number((err as { statusCode?: number }).statusCode) || 500
        : 500;
    const message = err instanceof Error ? err.message : 'WhatsApp Cloud API request failed.';
    writeAppLog('ERROR', 'api.whatsapp.send.error', { message });
    res.status(statusCode).json({ error: message });
  }
}
