import 'dotenv/config';
import http from 'http';
import express from 'express';
import path from 'path';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  GoogleGenAI,
  InteractionStatus,
  Modality,
  type LiveServerMessage,
} from '@google/genai';
import {
  buildLiveSystemInstruction,
  UPDATE_PUL_MIND_TOOL,
} from './src/agent/pulSystem.ts';
import type {
  BridgeStage,
  PulEmotion,
  PulReaction,
  SpeakerRole,
} from './src/types/pul.ts';

const PORT = Number(process.env.PORT || 3000);
const LIVE_MODEL = 'gemini-4-live';

process.on('unhandledRejection', (reason) => {
  console.error('[PUL] Unhandled rejection:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('[PUL] Uncaught exception:', err);
});

// Module-scope Live API client configured with v1beta (required for BidiGenerateContent)
const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

function formatSpeakerLabel(speaker: string | undefined): string {
  if (speaker === 'parent') return 'Parent';
  if (speaker === 'both') return 'Both Sides / Family';
  return 'Student';
}

function normalizeEmotion(raw: unknown): PulEmotion {
  const s = typeof raw === 'string' ? raw.toLowerCase() : '';
  if (raw === 'Concern' || /concern|worr|stress|anxi|cauti|tense/.test(s)) return 'Concern';
  if (raw === 'Empathic sadness' || /sad|empath|hurt|cry|grief|sorrow|pain/.test(s)) {
    return 'Empathic sadness';
  }
  if (raw === 'Hope' || /hope|optimis|warm|friend|happy|joy|encourag|positive/.test(s)) {
    return 'Hope';
  }
  return 'Calm neutrality';
}

function normalizeReaction(raw: unknown, emotion: PulEmotion): PulReaction {
  const s = typeof raw === 'string' ? raw.toLowerCase() : '';
  if (/wave|greet|hello|salam/.test(s)) return 'wave';
  if (/laugh|giggle|chuckle|funny|amused|joy/.test(s)) return 'laugh';
  if (/cry|tear|sad|sob|empath/.test(s)) return 'cry';
  if (/concern|worr|cauti|stress/.test(s)) return 'concern';
  if (/hope|uplift|inspir|bright/.test(s)) return 'hope';
  if (/think|thought|reason|analyz|curious|ponder/.test(s)) return 'think';
  if (/smil|warm|friend|happy|kind/.test(s)) return 'smile';
  if (/calm|neutral|steady/.test(s)) return 'calm';
  if (emotion === 'Concern') return 'concern';
  if (emotion === 'Empathic sadness') return 'cry';
  if (emotion === 'Hope') return 'hope';
  return 'smile';
}

function normalizeStage(raw: unknown): BridgeStage {
  const s = typeof raw === 'string' ? raw.toLowerCase() : '';
  if (s === 'decode' || /decod|feel|emotion|need|worr/.test(s)) return 'decode';
  if (s === 'reframe' || /refram|gap|misund|reason|perspective/.test(s)) return 'reframe';
  if (s === 'action' || /act|next|step|suggest|advis|plan|answer/.test(s)) return 'action';
  return 'listen';
}

function safeSend(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === ws.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // Socket closed mid-write
    }
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.removeHeader('Set-Cookie');
    next();
  });
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    const hasKey = Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    );
    res.json({
      ok: true,
      hasApiKey: hasKey,
      liveModel: LIVE_MODEL,
      apiVersion: 'v1beta',
      agent: {
        name: 'PUL – The Bridge',
        coInventors: ['Zaineb Eman', 'Tayyub Choudary'],
        contribution: '50/50 equal contribution',
      },
    });
  });

  app.get('/api/meta', (_req, res) => {
    res.json({
      name: 'PUL – The Bridge',
      coInventors: ['Zaineb Eman', 'Tayyub Choudary'],
      contribution: '50/50 equal contribution',
      purpose: 'Student and parent communication companion grounded in psychology',
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (
            filePath.endsWith('index.html') ||
            filePath.endsWith('sw.js') ||
            filePath.endsWith('registerSW.js') ||
            filePath.endsWith('manifest.webmanifest')
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 2 * 1024 * 1024 });

  const heartbeatInterval = setInterval(() => {
    wss.clients.forEach((ws) => {
      const sock = ws as WebSocket & { isAlive?: boolean };
      if (sock.isAlive === false) {
        try {
          sock.terminate();
        } catch {
          // Ignore terminate errors
        }
        return;
      }
      sock.isAlive = false;
      try {
        sock.ping();
      } catch {
        // Ignore ping errors
      }
    });
  }, 25000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  server.on('upgrade', (request, socket, head) => {
    try {
      const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      if (url.pathname === '/ws/live') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      } else {
        socket.destroy();
      }
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', async (clientWs, req) => {
    const trackedWs = clientWs as WebSocket & { isAlive?: boolean };
    trackedWs.isAlive = true;
    trackedWs.on('pong', () => {
      trackedWs.isAlive = true;
    });

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      safeSend(clientWs, {
        type: 'error',
        message: 'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.',
      });
      try {
        clientWs.close();
      } catch {
        // Ignore close error
      }
      return;
    }

    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const initialSpeaker = (url.searchParams.get('speaker') || 'student') as SpeakerRole;

    let closed = false;
    let lastSpeakerSent = initialSpeaker;
    const pendingClientMessages: Array<Record<string, unknown>> = [];
    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;

    function cleanupSession() {
      if (closed) return;
      closed = true;
      pendingClientMessages.length = 0;
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // Ignore close errors
        }
        liveSession = null;
      }
    }

    function forwardClientMessage(msg: Record<string, unknown>) {
      if (!liveSession || closed) return;

      try {
        if (msg.type === 'audio' && typeof msg.data === 'string' && msg.data) {
          liveSession.sendRealtimeInput({
            audio: {
              data: msg.data,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        } else if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim()) {
          const speakerLabel = formatSpeakerLabel(
            typeof msg.speaker === 'string' ? msg.speaker : lastSpeakerSent
          );
          liveSession.sendRealtimeInput({
            text: `[Perspective: ${speakerLabel}] ${msg.text.trim()}`,
          });
        } else if (
          msg.type === 'speaker_context' &&
          typeof msg.speaker === 'string' &&
          msg.speaker !== lastSpeakerSent
        ) {
          lastSpeakerSent = msg.speaker as SpeakerRole;
          liveSession.sendContextUpdate({
            systemInstruction: buildLiveSystemInstruction(formatSpeakerLabel(msg.speaker)),
          });
        }
      } catch (sendErr) {
        console.warn('[PUL] Failed to forward client message:', sendErr);
      }
    }

    clientWs.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as Record<string, unknown>;
        if (liveSession) {
          forwardClientMessage(msg);
        } else if (pendingClientMessages.length < 40) {
          pendingClientMessages.push(msg);
        } else if (msg.type !== 'audio') {
          pendingClientMessages.shift();
          pendingClientMessages.push(msg);
        }
      } catch {
        // Ignore malformed packets
      }
    });

    clientWs.on('error', (err) => {
      console.warn('[PUL] Client WebSocket error:', err?.message || err);
      cleanupSession();
    });

    clientWs.on('close', () => {
      cleanupSession();
    });

    try {
      const session = await liveAi.live.connect({
        model: LIVE_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: 'Zephyr',
              },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          tools: [{ functionDeclarations: [UPDATE_PUL_MIND_TOOL] }],
          systemInstruction: buildLiveSystemInstruction(formatSpeakerLabel(initialSpeaker)),
        },
        callbacks: {
          onopen: () => {
            safeSend(clientWs, { type: 'connected', model: LIVE_MODEL });
          },
          onmessage: (message: LiveServerMessage) => {
            if (closed) return;
            const content = message.serverContent;

            if (content?.interimInputTranscription?.text) {
              safeSend(clientWs, {
                type: 'interim_input_transcript',
                text: content.interimInputTranscription.text,
              });
            }

            if (content?.inputTranscription?.text) {
              safeSend(clientWs, {
                type: 'input_transcript',
                text: content.inputTranscription.text,
              });
            }

            if (content?.outputTranscription?.text) {
              safeSend(clientWs, {
                type: 'output_transcript',
                text: content.outputTranscription.text,
              });
            }

            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                safeSend(clientWs, {
                  type: 'audio',
                  data: part.inlineData.data,
                });
              }
            }

            if (content?.interrupted) {
              safeSend(clientWs, { type: 'interrupted' });
            }

            if (content?.interactionStatus) {
              safeSend(clientWs, {
                type: 'interaction_status',
                status:
                  content.interactionStatus === InteractionStatus.IN_PROGRESS
                    ? 'in_progress'
                    : 'idle',
              });
            }

            if (content?.turnComplete) {
              safeSend(clientWs, { type: 'turn_complete' });
            }

            for (const call of message.toolCall?.functionCalls ?? []) {
              if (call.name === 'update_pul_mind') {
                const args = (call.args || {}) as Record<string, unknown>;
                const emotion = normalizeEmotion(args.emotion);
                const reaction = normalizeReaction(args.reaction, emotion);
                const stage = normalizeStage(args.stage);
                safeSend(clientWs, {
                  type: 'mind_state',
                  state: {
                    emotion,
                    reaction,
                    stage,
                    intent: typeof args.intent === 'string' ? args.intent.trim() : '',
                    intensity:
                      args.intensity === 'High' || args.intensity === 'Low'
                        ? args.intensity
                        : 'Moderate',
                    trigger: typeof args.trigger === 'string' ? args.trigger.trim() : '',
                    step1_listening:
                      typeof args.step1_listening === 'string' ? args.step1_listening.trim() : '',
                    step2_feelingsAndWorries:
                      typeof args.step2_feelingsAndWorries === 'string'
                        ? args.step2_feelingsAndWorries.trim()
                        : '',
                    step3_misunderstandingPoint:
                      typeof args.step3_misunderstandingPoint === 'string'
                        ? args.step3_misunderstandingPoint.trim()
                        : '',
                    step4_respectfulNextStep:
                      typeof args.step4_respectfulNextStep === 'string'
                        ? args.step4_respectfulNextStep.trim()
                        : '',
                  },
                });
              }

              try {
                session.sendToolResponse({
                  functionResponses: [
                    {
                      id: call.id,
                      name: call.name,
                      response: { ok: true },
                    },
                  ],
                });
              } catch (toolErr) {
                console.warn('[PUL] Failed to send tool response:', toolErr);
              }
            }
          },
          onerror: (errEvent) => {
            const msg =
              errEvent && typeof errEvent === 'object' && 'message' in errEvent
                ? String((errEvent as { message?: string }).message)
                : 'Gemini Live API connection error.';
            safeSend(clientWs, { type: 'error', message: msg });
          },
          onclose: (closeEvent) => {
            if (!closed) {
              const reason = closeEvent?.reason ? ` (${closeEvent.reason})` : '';
              safeSend(clientWs, {
                type: 'live_closed',
                code: closeEvent?.code,
                message: `Live voice session closed${reason}.`,
              });
            }
          },
        },
      });

      if (closed) {
        try {
          session.close();
        } catch {
          // Ignore close error
        }
        return;
      }

      liveSession = session;
      safeSend(clientWs, { type: 'session_ready', model: LIVE_MODEL });

      while (pendingClientMessages.length > 0) {
        const nextMsg = pendingClientMessages.shift();
        if (nextMsg) forwardClientMessage(nextMsg);
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to connect to Gemini Live API.';
      safeSend(clientWs, {
        type: 'error',
        message: `Gemini Live API error: ${msg}`,
      });
      try {
        clientWs.close();
      } catch {
        // Ignore close error
      }
    }
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`PUL – The Bridge Live API server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
