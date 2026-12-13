import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  estimateKitchenPrepTime,
  generateAnalyticsInsights,
  verifyPaymentScreenshot,
  writeAppLog,
} from './lib/geminiService';
import { handleWhatsAppCloudAction } from './lib/whatsappService';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.use((req, _res, next) => {
    if (req.path.startsWith('/api/')) {
      writeAppLog('INFO', 'http.request', {
        method: req.method,
        path: req.path,
      });
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      runtime: 'express',
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ),
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/gemini/verify-screenshot', async (req, res) => {
    try {
      const result = await verifyPaymentScreenshot(req.body || {});
      res.json(result);
    } catch (err: unknown) {
      const statusCode =
        typeof err === 'object' && err !== null && 'statusCode' in err
          ? Number((err as { statusCode?: number }).statusCode) || 500
          : 500;
      const message = err instanceof Error ? err.message : 'Gemini verification failed.';
      writeAppLog('ERROR', 'express.gemini.verify_screenshot.error', { message });
      res.status(statusCode).json({ error: message });
    }
  });

  app.post('/api/gemini/analytics-insight', async (req, res) => {
    try {
      const result = await generateAnalyticsInsights(req.body || {});
      res.json(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate AI insight.';
      writeAppLog('ERROR', 'express.gemini.analytics_insight.error', { message });
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/gemini/prep-estimate', async (req, res) => {
    try {
      const result = await estimateKitchenPrepTime(req.body || {});
      res.json(result);
    } catch (err: unknown) {
      const statusCode =
        typeof err === 'object' && err !== null && 'statusCode' in err
          ? Number((err as { statusCode?: number }).statusCode) || 500
          : 500;
      const message = err instanceof Error ? err.message : 'Failed to estimate prep time.';
      writeAppLog('ERROR', 'express.gemini.prep_estimate.error', { message });
      res.status(statusCode).json({ error: message });
    }
  });

  app.post('/api/whatsapp/send', async (req, res) => {
    try {
      const result = await handleWhatsAppCloudAction(req.body || {});
      res.status(result.ok ? 200 : 400).json(result);
    } catch (err: unknown) {
      const statusCode =
        typeof err === 'object' && err !== null && 'statusCode' in err
          ? Number((err as { statusCode?: number }).statusCode) || 500
          : 500;
      const message = err instanceof Error ? err.message : 'WhatsApp Cloud API request failed.';
      writeAppLog('ERROR', 'express.whatsapp.send.error', { message });
      res.status(statusCode).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, '.');
    const publicDist = path.resolve(process.cwd(), 'dist');
    const staticRoot = distDir.endsWith('dist') ? distDir : publicDist;
    app.use(express.static(staticRoot));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(staticRoot, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    writeAppLog('INFO', 'server.started', { port: PORT });
  });
}

startServer();
