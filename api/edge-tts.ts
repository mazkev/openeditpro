import type { IncomingMessage, ServerResponse } from 'node:http';
import { EdgeTTS } from 'node-edge-tts';

const MAX_BODY_BYTES = 32 * 1024; // 32 KB max JSON payload
const MAX_TEXT_CHARS = 5000;

interface EdgeTTSRequestBody {
  text?: string;
  voice?: string;
  rate?: string;
  pitch?: string;
  volume?: string;
}

function sendJson(res: ServerResponse, statusCode: number, payload: Record<string, string>) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

async function synthesizeAndRespond(res: ServerResponse, params: EdgeTTSRequestBody) {
  const cleanText = (params.text || '').trim();
  if (!cleanText) {
    return sendJson(res, 400, { error: 'Text cannot be empty' });
  }
  if (cleanText.length > MAX_TEXT_CHARS) {
    return sendJson(res, 413, { error: `Text exceeds maximum length of ${MAX_TEXT_CHARS} characters` });
  }

  const tts = new EdgeTTS({
    voice: params.voice || 'id-ID-ArdiNeural',
    rate: params.rate || '+0%',
    pitch: params.pitch || '+0Hz',
    volume: params.volume || '+0%',
    timeout: 25000,
  });

  const buffers: Buffer[] = [];
  for await (const chunk of tts.streamAudio(cleanText)) {
    if (Buffer.isBuffer(chunk)) {
      buffers.push(chunk);
    }
  }

  if (buffers.length === 0) {
    throw new Error('No audio generated from Edge TTS');
  }

  const fullBuffer = Buffer.concat(buffers);
  res.statusCode = 200;
  res.setHeader('Content-Type', 'audio/mpeg');
  res.setHeader('Content-Length', fullBuffer.length);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.end(fullBuffer);
}

/**
 * Production-ready Node/Vercel HTTP handler for Edge TTS.
 * Reused by both Vite dev/preview middleware and serverless deployments (/api/edge-tts).
 */
export default async function edgeTTSHandler(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method === 'POST') {
    let bodyBytes = 0;
    const chunks: Buffer[] = [];
    let aborted = false;

    req.on('data', (chunk: Buffer | string) => {
      if (aborted) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      bodyBytes += buf.length;
      if (bodyBytes > MAX_BODY_BYTES) {
        aborted = true;
        sendJson(res, 413, { error: 'Request payload too large' });
        req.destroy();
        return;
      }
      chunks.push(buf);
    });

    req.on('end', async () => {
      if (aborted) return;
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        const body = JSON.parse(raw || '{}') as EdgeTTSRequestBody;
        await synthesizeAndRespond(res, body);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'TTS Error';
        console.error('[Edge TTS Handler Error]:', msg);
        if (!res.headersSent) {
          sendJson(res, 500, { error: msg });
        }
      }
    });
    return;
  }

  if (req.method === 'GET') {
    try {
      const urlObj = new URL(req.url || '/', 'http://localhost');
      await synthesizeAndRespond(res, {
        text: urlObj.searchParams.get('text') || '',
        voice: urlObj.searchParams.get('voice') || 'id-ID-ArdiNeural',
        rate: urlObj.searchParams.get('rate') || '+0%',
        pitch: urlObj.searchParams.get('pitch') || '+0Hz',
        volume: urlObj.searchParams.get('volume') || '+0%',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'TTS Error';
      console.error('[Edge TTS Handler Error]:', msg);
      if (!res.headersSent) {
        sendJson(res, 500, { error: msg });
      }
    }
    return;
  }

  res.statusCode = 405;
  res.end('Method Not Allowed');
}
