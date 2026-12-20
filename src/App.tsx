import React, { Suspense, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Keyboard,
  Layers,
  Mic,
  MicOff,
  PhoneOff,
  RotateCcw,
  Send,
  WifiOff,
} from 'lucide-react';
import { PWAInstallButton } from './components/PWAInstallButton';
import { useNetworkState } from './hooks/usePWAInstall';

const PulRobotCanvas = React.lazy(() => import('./components/PulRobotCanvas'));
import type {
  BridgeStage,
  EmotionIntensity,
  PulEmotion,
  PulMindSnapshot,
  PulReaction,
  RobotExpressionState,
  SpeakerRole,
} from './types/pul';

interface LiveTurn {
  id: string;
  role: 'user' | 'pul';
  speaker?: SpeakerRole;
  text: string;
}

const STAGE_ORDER: BridgeStage[] = ['listen', 'decode', 'reframe', 'action'];

const STAGE_LABELS: Record<BridgeStage, { num: string; title: string; fallback: string }> = {
  listen: {
    num: '01',
    title: 'Listen',
    fallback: 'Hearing both facts and context without judgement.',
  },
  decode: {
    num: '02',
    title: 'Decode',
    fallback: 'Spotting underlying feelings, autonomy, and care.',
  },
  reframe: {
    num: '03',
    title: 'Reframe',
    fallback: 'Finding where worry may sound like distrust.',
  },
  action: {
    num: '04',
    title: 'Next Step',
    fallback: 'One calm, practical phrasing to move forward.',
  },
};

const QUICK_STARTERS: Array<{ label: string; prompt: string }> = [
  {
    label: '3-min full intro',
    prompt:
      '3 minute ke andar apna mukammal aur impressive presentation intro do — dono co-inventors Zaineb Eman aur Tayyub Choudary ka barabar 50/50 contribution mention karo, psychological way mein apna purpose aur 4-stage agentic logic workflow ek real family example ke sath samjhao, aur phir Q&A ke liye invite karo.',
  },
  {
    label: 'Psychology Q&A',
    prompt:
      'Fundamentals of Psychology se Lazarus Cognitive Appraisal, Self-Determination Theory aur Carl Rogers Active Listening ek student-parent example ke sath explain karo.',
  },
  {
    label: 'Career tension',
    prompt:
      'Main AI parhna chahta hoon lekin parents doctor ya engineer banana chahte hain. Samajh nahi aa raha kaise baat karoon.',
  },
  {
    label: 'Bridge both sides',
    prompt:
      'Ghar mein baat karte waqt behas shuru ho jati hai. Hum dono ko ek dusre ko samajhne ka logical tareeqa batao.',
  },
];

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window & {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return win.AudioContext || win.webkitAudioContext || null;
}

function createAudioContext(preferredRate?: number): AudioContext {
  const Ctor = getAudioContextConstructor();
  if (!Ctor) {
    throw new Error(
      'Audio is not supported in this browser. Please open PUL in an updated Chrome, Edge, or Safari browser.'
    );
  }
  if (preferredRate) {
    try {
      return new Ctor({ sampleRate: preferredRate });
    } catch {
      return new Ctor();
    }
  }
  return new Ctor();
}

function mapEmotionToReaction(emotion: PulEmotion): PulReaction {
  switch (emotion) {
    case 'Concern':
      return 'concern';
    case 'Empathic sadness':
      return 'cry';
    case 'Hope':
      return 'hope';
    default:
      return 'smile';
  }
}

function mapEmotionToExpression(emotion: PulEmotion): RobotExpressionState {
  switch (emotion) {
    case 'Concern':
      return 'concern';
    case 'Empathic sadness':
      return 'empathy';
    case 'Hope':
      return 'hope';
    default:
      return 'idle';
  }
}

function emotionDotColor(emotion: PulEmotion): string {
  switch (emotion) {
    case 'Concern':
      return 'bg-amber-400';
    case 'Empathic sadness':
      return 'bg-indigo-400';
    case 'Hope':
      return 'bg-teal-400';
    default:
      return 'bg-sky-400';
  }
}

function emotionDisplayName(emotion: PulEmotion): string {
  switch (emotion) {
    case 'Concern':
      return 'Caring Concern';
    case 'Empathic sadness':
      return 'Deep Empathy';
    case 'Hope':
      return 'Hopeful';
    default:
      return 'Calm & Neutral';
  }
}

function inferReactionFromTranscript(text: string): PulReaction | null {
  const lower = text.toLowerCase();
  if (/\b(haha|hehe|hansi|hans|khushi|lol|funny|maza)\b/.test(lower)) {
    return 'laugh';
  }
  if (/\b(rona|ro raha|ro rahi|aansu|tears|cry|crying|dil toot|dard|takleef)\b/.test(lower)) {
    return 'cry';
  }
  if (/\b(assalam|salam|hello|hi pul|hey pul|khush amdeed)\b/.test(lower)) {
    return 'wave';
  }
  if (/\b(umeed|hope|behtar|pyaar|bharosa|mil kar)\b/.test(lower)) {
    return 'hope';
  }
  if (/\b(fikr|tension|stress|pareshaan|worry|concern|dar)\b/.test(lower)) {
    return 'concern';
  }
  return null;
}

function appendCleanChunk(existing: string, incoming: string): string {
  if (!incoming) return existing;
  if (!existing) return incoming.replace(/^\s+/, '');
  const trimmedNext = incoming.trim();
  const trimmedPrev = existing.trim();
  if (!trimmedNext) return existing;
  if (trimmedNext.length >= 6 && (trimmedNext === trimmedPrev || trimmedPrev.endsWith(trimmedNext))) {
    return existing;
  }
  if (trimmedPrev.length >= 8 && trimmedNext.startsWith(trimmedPrev)) {
    return incoming;
  }
  return `${existing}${incoming}`.replace(/[ \t]{2,}/g, ' ');
}

function humanStateCaption(
  state: RobotExpressionState,
  emotion: PulEmotion,
  isConnecting: boolean
): string {
  if (isConnecting) return 'Connecting';
  switch (state) {
    case 'listening':
      return 'Listening';
    case 'thinking':
      return 'Thinking';
    case 'speaking':
      if (emotion === 'Concern') return 'Speaking · Caring';
      if (emotion === 'Empathic sadness') return 'Speaking · Understanding';
      if (emotion === 'Hope') return 'Speaking · Hopeful';
      return 'Speaking';
    case 'concern':
      return 'Caring';
    case 'empathy':
      return 'Understanding';
    case 'hope':
      return 'Hopeful';
    default:
      return '';
  }
}

function speakerShortLabel(role: SpeakerRole | undefined): string {
  if (role === 'parent') return 'Parent';
  if (role === 'both') return 'Both';
  return 'Student';
}

function resampleTo16k(input: Float32Array, inputRate: number): Float32Array {
  if (inputRate === 16000) return input;
  const targetRate = 16000;
  const ratio = inputRate / targetRate;
  const newLength = Math.floor(input.length / ratio);
  const output = new Float32Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const a = input[idx] || 0;
    const b = idx + 1 < input.length ? input[idx + 1] : a;
    output[i] = a + (b - a) * frac;
  }
  return output;
}

function floatToPcm16Base64(floatSamples: Float32Array): string {
  const bytes = new Uint8Array(floatSamples.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < floatSamples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, floatSamples[i]));
    const int16 = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    view.setInt16(i * 2, int16, true);
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64PcmToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const float32 = new Float32Array(new ArrayBuffer(sampleCount * 4));
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

const INITIAL_MIND: PulMindSnapshot = {
  emotion: 'Calm neutrality',
  reaction: 'smile',
  intensity: 'Low',
  stage: 'listen',
  intent: '',
  trigger: '',
  step1_listening: '',
  step2_feelingsAndWorries: '',
  step3_misunderstandingPoint: '',
  step4_respectfulNextStep: '',
};

export default function App() {
  const [speaker, setSpeaker] = useState<SpeakerRole>('student');
  const [turns, setTurns] = useState<LiveTurn[]>([]);
  const [liveUserDraft, setLiveUserDraft] = useState('');
  const [livePulDraft, setLivePulDraft] = useState('');
  const [expressionState, setExpressionState] = useState<RobotExpressionState>('idle');
  const [currentEmotion, setCurrentEmotion] = useState<PulEmotion>('Calm neutrality');
  const [currentReaction, setCurrentReaction] = useState<PulReaction>('smile');
  const [mindSnapshot, setMindSnapshot] = useState<PulMindSnapshot>(INITIAL_MIND);
  const [showBridgePanel, setShowBridgePanel] = useState(true);

  const [isLiveActive, setIsLiveActive] = useState(false);
  const [isMicOn, setIsMicOn] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [showTextInput, setShowTextInput] = useState(false);
  const [typedInput, setTypedInput] = useState('');
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [meterLevel, setMeterLevel] = useState(0);
  const { isOnline, isSlowNetwork } = useNetworkState();
  const isSlowNetworkRef = useRef<boolean>(false);

  const speechLevelRef = useRef<number>(0);
  const speechToneRef = useRef<number>(0.5);
  const micLevelRef = useRef<number>(0);

  const wsRef = useRef<WebSocket | null>(null);
  const speakerRef = useRef<SpeakerRole>(speaker);
  const isMicOnRef = useRef<boolean>(false);
  const currentEmotionRef = useRef<PulEmotion>('Calm neutrality');
  const reactionResetTimerRef = useRef<number>(0);

  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micHighpassRef = useRef<BiquadFilterNode | null>(null);
  const micProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const micZeroGainRef = useRef<GainNode | null>(null);

  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const speechMeterRafRef = useRef<number>(0);
  const lastPlaybackEndedAtRef = useRef<number>(0);
  const bargeInStreakRef = useRef<number>(0);

  // Separate committed and interim input transcripts to eliminate duplication
  const committedUserRef = useRef<string>('');
  const interimUserRef = useRef<string>('');
  const pulDraftRef = useRef<string>('');
  const turnFinalizedRef = useRef<boolean>(false);
  const meterUpdateAtRef = useRef<number>(0);

  const desktopChatScrollRef = useRef<HTMLDivElement | null>(null);
  const mobileScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    isSlowNetworkRef.current = isSlowNetwork;
  }, [isSlowNetwork]);

  useEffect(() => {
    speakerRef.current = speaker;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'speaker_context', speaker }));
    }
  }, [speaker]);

  useEffect(() => {
    desktopChatScrollRef.current?.scrollTo({
      top: desktopChatScrollRef.current.scrollHeight,
      behavior: 'smooth',
    });
    mobileScrollRef.current?.scrollTo({
      top: mobileScrollRef.current.scrollHeight,
      behavior: 'smooth',
    });
  }, [turns, liveUserDraft, livePulDraft]);

  useEffect(() => {
    return () => {
      window.clearTimeout(reactionResetTimerRef.current);
      endLiveSession();
    };
  }, []);

  function updateVisibleUserDraft() {
    const combined = [committedUserRef.current.trim(), interimUserRef.current.trim()]
      .filter(Boolean)
      .join(' ')
      .trim();
    setLiveUserDraft(combined);
  }

  function stopOutputAudio() {
    cancelAnimationFrame(speechMeterRafRef.current);
    speechLevelRef.current = 0;
    speechToneRef.current = 0.5;
    nextStartTimeRef.current = 0;
    lastPlaybackEndedAtRef.current = performance.now();
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // Ignore already-stopped source
      }
      src.disconnect();
    });
    activeSourcesRef.current.clear();
    setMeterLevel(0);
  }

  function stopMicrophone() {
    isMicOnRef.current = false;
    setIsMicOn(false);
    micLevelRef.current = 0;
    bargeInStreakRef.current = 0;
    if (micHighpassRef.current) {
      try {
        micHighpassRef.current.disconnect();
      } catch {
        // Ignore
      }
      micHighpassRef.current = null;
    }
    if (micProcessorRef.current) {
      micProcessorRef.current.disconnect();
      micProcessorRef.current.onaudioprocess = null;
      micProcessorRef.current = null;
    }
    if (micZeroGainRef.current) {
      try {
        micZeroGainRef.current.disconnect();
      } catch {
        // Ignore
      }
      micZeroGainRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (inputAudioCtxRef.current) {
      inputAudioCtxRef.current.close().catch(() => {});
      inputAudioCtxRef.current = null;
    }
  }

  function ensureOutputAudioContext(): AudioContext {
    if (!outputAudioCtxRef.current || outputAudioCtxRef.current.state === 'closed') {
      const ctx = createAudioContext(24000);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.65;
      analyser.connect(ctx.destination);
      outputAudioCtxRef.current = ctx;
      outputAnalyserRef.current = analyser;
    }
    if (outputAudioCtxRef.current.state === 'suspended') {
      void outputAudioCtxRef.current.resume().catch(() => {});
    }
    return outputAudioCtxRef.current;
  }

  function startSpeechAmplitudeLoop() {
    cancelAnimationFrame(speechMeterRafRef.current);
    const analyser = outputAnalyserRef.current;
    if (!analyser) return;
    const timeData = new Uint8Array(analyser.frequencyBinCount);
    const freqData = new Uint8Array(analyser.frequencyBinCount);

    const tick = () => {
      if (activeSourcesRef.current.size === 0) {
        speechLevelRef.current = 0;
        speechToneRef.current = 0.5;
        setMeterLevel(0);
        return;
      }
      analyser.getByteTimeDomainData(timeData);
      analyser.getByteFrequencyData(freqData);

      let sumSq = 0;
      for (let i = 0; i < timeData.length; i++) {
        const n = (timeData[i] - 128) / 128;
        sumSq += n * n;
      }
      const amp = Math.min(1, Math.sqrt(sumSq / timeData.length) * 4.4);
      speechLevelRef.current = amp;

      // Spectral balance drives natural vowel width (rounded O vs wide E/A)
      let lowEnergy = 0;
      let midHighEnergy = 0;
      const split = Math.floor(freqData.length * 0.25);
      for (let i = 0; i < freqData.length; i++) {
        if (i < split) lowEnergy += freqData[i];
        else midHighEnergy += freqData[i];
      }
      const total = lowEnergy + midHighEnergy + 1;
      speechToneRef.current = Math.max(0.15, Math.min(1, (midHighEnergy / total) * 2.1));

      const now = performance.now();
      if (now - meterUpdateAtRef.current > 80) {
        meterUpdateAtRef.current = now;
        setMeterLevel(amp);
      }

      speechMeterRafRef.current = requestAnimationFrame(tick);
    };
    speechMeterRafRef.current = requestAnimationFrame(tick);
  }

  function schedulePcmAudioChunk(base64Pcm: string) {
    const ctx = ensureOutputAudioContext();
    const analyser = outputAnalyserRef.current;
    if (!analyser) return;

    const samples = base64PcmToFloat32(base64Pcm);
    if (samples.length === 0) return;

    const buffer = ctx.createBuffer(1, samples.length, 24000);
    buffer.copyToChannel(samples, 0);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(analyser);

    // Gentle jitter buffer on burst start smooths out crackle on slow internet & older laptops
    const startTime =
      nextStartTimeRef.current <= ctx.currentTime + 0.01
        ? ctx.currentTime + (isSlowNetworkRef.current ? 0.14 : 0.06)
        : nextStartTimeRef.current;
    nextStartTimeRef.current = startTime + buffer.duration;

    activeSourcesRef.current.add(source);
    setExpressionState('speaking');
    startSpeechAmplitudeLoop();

    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0) {
        speechLevelRef.current = 0;
        speechToneRef.current = 0.5;
        nextStartTimeRef.current = 0;
        lastPlaybackEndedAtRef.current = performance.now();
        setMeterLevel(0);
        if (turnFinalizedRef.current) {
          setExpressionState(
            isMicOnRef.current
              ? 'listening'
              : mapEmotionToExpression(currentEmotionRef.current)
          );
        }
      }
    };

    source.start(startTime);
  }

  function commitUserDraftOnly() {
    const uText = [committedUserRef.current.trim(), interimUserRef.current.trim()]
      .filter(Boolean)
      .join(' ')
      .trim();
    committedUserRef.current = '';
    interimUserRef.current = '';
    setLiveUserDraft('');
    if (!uText) return;

    setTurns((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === 'user' && last.text === uText) return prev;
      return [
        ...prev,
        {
          id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          role: 'user',
          speaker: speakerRef.current,
          text: uText,
        },
      ];
    });
  }

  function flushTranscriptDrafts() {
    const uText = [committedUserRef.current.trim(), interimUserRef.current.trim()]
      .filter(Boolean)
      .join(' ')
      .trim();
    const pText = pulDraftRef.current.trim();

    if (uText || pText) {
      setTurns((prev) => {
        const next = [...prev];
        if (uText) {
          const lastU = next[next.length - 1];
          if (!(lastU && lastU.role === 'user' && lastU.text === uText)) {
            next.push({
              id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              role: 'user',
              speaker: speakerRef.current,
              text: uText,
            });
          }
        }
        if (pText) {
          const lastP = next[next.length - 1];
          if (!(lastP && lastP.role === 'pul' && lastP.text === pText)) {
            next.push({
              id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              role: 'pul',
              text: pText,
            });
          }
        }
        return next;
      });
    }

    committedUserRef.current = '';
    interimUserRef.current = '';
    pulDraftRef.current = '';
    setLiveUserDraft('');
    setLivePulDraft('');
  }

  function openLiveSocket(): Promise<WebSocket> {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      return Promise.resolve(wsRef.current);
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const offlineErr = new Error('No internet connection. Please reconnect to talk to PUL.');
      setErrorNotice(offlineErr.message);
      return Promise.reject(offlineErr);
    }

    return new Promise((resolve, reject) => {
      setIsConnecting(true);
      setErrorNotice(null);
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(
        `${proto}//${window.location.host}/ws/live?speaker=${encodeURIComponent(
          speakerRef.current
        )}`
      );
      wsRef.current = ws;

      let settled = false;
      const connectTimer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          setIsConnecting(false);
          setIsLiveActive(false);
          try {
            ws.close();
          } catch {
            // Ignore
          }
          const timeoutErr = new Error(
            'Connection timed out. Please check your internet and tap Talk to PUL again.'
          );
          setErrorNotice(timeoutErr.message);
          reject(timeoutErr);
        }
      }, 15000);

      const clearTimer = () => window.clearTimeout(connectTimer);

      ws.onopen = () => {
        setIsLiveActive(true);
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data) as Record<string, unknown>;

          if (msg.type === 'session_ready') {
            clearTimer();
            setIsConnecting(false);
            if (!settled) {
              settled = true;
              resolve(ws);
            }
          } else if (msg.type === 'interim_input_transcript' && typeof msg.text === 'string') {
            interimUserRef.current = msg.text.trim();
            updateVisibleUserDraft();
          } else if (msg.type === 'input_transcript' && typeof msg.text === 'string') {
            interimUserRef.current = '';
            committedUserRef.current = appendCleanChunk(committedUserRef.current, msg.text);
            updateVisibleUserDraft();
            const userCue = inferReactionFromTranscript(committedUserRef.current);
            if (userCue) {
              setCurrentReaction(userCue);
            }
            if (activeSourcesRef.current.size === 0) {
              setExpressionState('thinking');
            }
          } else if (msg.type === 'output_transcript' && typeof msg.text === 'string') {
            if (committedUserRef.current.trim() || interimUserRef.current.trim()) {
              commitUserDraftOnly();
            }
            turnFinalizedRef.current = false;
            pulDraftRef.current = appendCleanChunk(pulDraftRef.current, msg.text);
            setLivePulDraft(pulDraftRef.current);
            const pulCue = inferReactionFromTranscript(msg.text);
            if (pulCue) {
              setCurrentReaction(pulCue);
            }
          } else if (msg.type === 'audio' && typeof msg.data === 'string') {
            if (committedUserRef.current.trim() || interimUserRef.current.trim()) {
              commitUserDraftOnly();
            }
            turnFinalizedRef.current = false;
            schedulePcmAudioChunk(msg.data);
          } else if (msg.type === 'mind_state' && msg.state && typeof msg.state === 'object') {
            const stateObj = msg.state as Partial<PulMindSnapshot> & {
              emotion: PulEmotion;
              intensity?: EmotionIntensity;
            };
            const nextEmotion = stateObj.emotion || 'Calm neutrality';
            const nextReaction =
              stateObj.reaction ?? mapEmotionToReaction(nextEmotion);
            currentEmotionRef.current = nextEmotion;
            setCurrentEmotion(nextEmotion);
            setCurrentReaction(nextReaction);

            setMindSnapshot((prev) => ({
              emotion: nextEmotion,
              reaction: nextReaction,
              intensity: stateObj.intensity || prev.intensity,
              stage: stateObj.stage || prev.stage,
              intent: stateObj.intent || prev.intent,
              trigger: stateObj.trigger || prev.trigger,
              step1_listening: stateObj.step1_listening || prev.step1_listening,
              step2_feelingsAndWorries:
                stateObj.step2_feelingsAndWorries || prev.step2_feelingsAndWorries,
              step3_misunderstandingPoint:
                stateObj.step3_misunderstandingPoint || prev.step3_misunderstandingPoint,
              step4_respectfulNextStep:
                stateObj.step4_respectfulNextStep || prev.step4_respectfulNextStep,
            }));

            window.clearTimeout(reactionResetTimerRef.current);
            if (nextReaction === 'wave' || nextReaction === 'laugh') {
              reactionResetTimerRef.current = window.setTimeout(() => {
                setCurrentReaction(mapEmotionToReaction(currentEmotionRef.current));
              }, 3400);
            }
            if (activeSourcesRef.current.size === 0) {
              setExpressionState(mapEmotionToExpression(nextEmotion));
            }
          } else if (msg.type === 'interaction_status' && typeof msg.status === 'string') {
            if (msg.status === 'idle' && activeSourcesRef.current.size === 0) {
              setExpressionState(
                isMicOnRef.current
                  ? 'listening'
                  : mapEmotionToExpression(currentEmotionRef.current)
              );
            }
          } else if (msg.type === 'interrupted') {
            stopOutputAudio();
            flushTranscriptDrafts();
            turnFinalizedRef.current = true;
            setExpressionState(isMicOnRef.current ? 'listening' : 'idle');
          } else if (msg.type === 'turn_complete') {
            turnFinalizedRef.current = true;
            flushTranscriptDrafts();
            if (activeSourcesRef.current.size === 0) {
              setExpressionState(
                isMicOnRef.current
                  ? 'listening'
                  : mapEmotionToExpression(currentEmotionRef.current)
              );
            }
          } else if (msg.type === 'error' && typeof msg.message === 'string') {
            clearTimer();
            setIsConnecting(false);
            setErrorNotice(msg.message);
            if (!settled) {
              settled = true;
              reject(new Error(msg.message));
            }
          } else if (msg.type === 'live_closed') {
            clearTimer();
            setIsConnecting(false);
            setIsLiveActive(false);
            stopMicrophone();
            setExpressionState('idle');
            if (typeof msg.message === 'string') {
              setErrorNotice(msg.message);
            }
          }
        } catch {
          // Ignore malformed packet
        }
      };

      ws.onerror = () => {
        clearTimer();
        setIsConnecting(false);
        setIsLiveActive(false);
        const err = new Error('Could not connect voice session. Please check your internet.');
        setErrorNotice(err.message);
        if (!settled) {
          settled = true;
          reject(err);
        }
      };

      ws.onclose = () => {
        clearTimer();
        setIsConnecting(false);
        setIsLiveActive(false);
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
      };
    });
  }

  async function startMicrophoneStream(ws: WebSocket) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error(
        'Microphone is not supported in this browser window. Please open PUL in Edge or Chrome.'
      );
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    });
    micStreamRef.current = stream;

    // Capture at native device sample rate (supports older iOS webkitAudioContext + Windows Realtek/Bluetooth)
    const inputCtx = createAudioContext();
    inputAudioCtxRef.current = inputCtx;
    if (inputCtx.state === 'suspended') {
      await inputCtx.resume().catch(() => {});
    }

    const source = inputCtx.createMediaStreamSource(stream);
    // Gentle high-pass filter cuts laptop fan rumble and AC hum before speech detection
    const highpass = inputCtx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 85;
    micHighpassRef.current = highpass;

    const bufferSize = inputCtx.sampleRate > 24000 ? 4096 : 2048;
    const processor = inputCtx.createScriptProcessor(bufferSize, 1, 1);
    micProcessorRef.current = processor;

    // Route through zero-gain node so mic audio NEVER bleeds/echoes into Windows speakers
    const zeroGain = inputCtx.createGain();
    zeroGain.gain.value = 0;
    micZeroGainRef.current = zeroGain;

    source.connect(highpass);
    highpass.connect(processor);
    processor.connect(zeroGain);
    zeroGain.connect(inputCtx.destination);

    isMicOnRef.current = true;
    setIsMicOn(true);
    setExpressionState('listening');

    processor.onaudioprocess = (ev) => {
      if (!isMicOnRef.current || ws.readyState !== WebSocket.OPEN) {
        micLevelRef.current = 0;
        return;
      }

      // Slow-internet backpressure guard: skip frame if socket queue is backed up
      if (ws.bufferedAmount > 64 * 1024) {
        return;
      }

      const rawSamples = ev.inputBuffer.getChannelData(0);
      let sumSq = 0;
      for (let i = 0; i < rawSamples.length; i++) {
        sumSq += rawSamples[i] * rawSamples[i];
      }
      const rms = Math.sqrt(sumSq / rawSamples.length);

      const isPulSpeaking = activeSourcesRef.current.size > 0;
      const inAcousticTail = performance.now() - lastPlaybackEndedAtRef.current < 320;

      // Smart barge-in gate prevents speaker echo while keeping normal listening ultra-sensitive
      if (isPulSpeaking || inAcousticTail) {
        if (rms > 0.06) {
          bargeInStreakRef.current += 1;
        } else {
          bargeInStreakRef.current = 0;
        }
        if (bargeInStreakRef.current < 2) {
          micLevelRef.current = 0;
          return;
        }
      } else {
        bargeInStreakRef.current = 0;
      }

      const normLevel = Math.min(1, rms * 5.6);
      micLevelRef.current = normLevel;

      if (!isPulSpeaking) {
        const now = performance.now();
        if (now - meterUpdateAtRef.current > 100) {
          meterUpdateAtRef.current = now;
          setMeterLevel(normLevel);
        }
      }

      const pcm16k = resampleTo16k(rawSamples, inputCtx.sampleRate);
      const base64 = floatToPcm16Base64(pcm16k);
      try {
        ws.send(JSON.stringify({ type: 'audio', data: base64 }));
      } catch {
        // Socket closing
      }
    };
  }

  async function handleStartLiveVoice() {
    if (isConnecting) return;
    setErrorNotice(null);
    ensureOutputAudioContext();

    try {
      const ws = await openLiveSocket();
      if (!isMicOnRef.current) {
        await startMicrophoneStream(ws);
      }
    } catch (err: unknown) {
      stopMicrophone();
      setExpressionState('idle');
      setErrorNotice(
        err instanceof Error
          ? err.message
          : 'Please allow microphone access to speak with PUL.'
      );
    }
  }

  function handleToggleMicMute() {
    if (!isLiveActive) return;
    const next = !isMicOnRef.current;
    isMicOnRef.current = next;
    setIsMicOn(next);
    if (!next) {
      micLevelRef.current = 0;
      setMeterLevel(0);
      if (activeSourcesRef.current.size === 0) {
        setExpressionState(mapEmotionToExpression(currentEmotionRef.current));
      }
    } else if (activeSourcesRef.current.size === 0) {
      setExpressionState('listening');
    }
  }

  function endLiveSession() {
    stopOutputAudio();
    stopMicrophone();
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore
      }
      wsRef.current = null;
    }
    setIsLiveActive(false);
    setIsConnecting(false);
    setExpressionState('idle');
  }

  async function sendLiveTextMessage(text: string) {
    const clean = text.trim();
    if (!clean) return;

    setErrorNotice(null);
    ensureOutputAudioContext();
    stopOutputAudio();

    try {
      const ws = await openLiveSocket();
      setExpressionState('thinking');
      const userCue = inferReactionFromTranscript(clean);
      setCurrentReaction(userCue ?? 'think');
      turnFinalizedRef.current = false;

      setTurns((prev) => [
        ...prev,
        {
          id: `u_${Date.now()}`,
          role: 'user',
          speaker,
          text: clean,
        },
      ]);

      ws.send(
        JSON.stringify({
          type: 'text',
          speaker,
          text: clean,
        })
      );
    } catch (err: unknown) {
      setExpressionState('idle');
      setErrorNotice(
        err instanceof Error ? err.message : 'Unable to send message right now.'
      );
    }
  }

  function cyclePerspective() {
    setSpeaker((prev) =>
      prev === 'student' ? 'parent' : prev === 'parent' ? 'both' : 'student'
    );
  }

  function handleRestart() {
    endLiveSession();
    setTurns([]);
    setLiveUserDraft('');
    setLivePulDraft('');
    committedUserRef.current = '';
    interimUserRef.current = '';
    pulDraftRef.current = '';
    setCurrentEmotion('Calm neutrality');
    currentEmotionRef.current = 'Calm neutrality';
    setCurrentReaction('smile');
    setMindSnapshot(INITIAL_MIND);
    setErrorNotice(null);
    setTypedInput('');
  }

  const hasConversation =
    turns.length > 0 || Boolean(liveUserDraft) || Boolean(livePulDraft);
  const statusCaption = humanStateCaption(expressionState, currentEmotion, isConnecting);
  const activeStageIndex = STAGE_ORDER.indexOf(mindSnapshot.stage);

  function getStageDetail(stage: BridgeStage): string {
    switch (stage) {
      case 'listen':
        return mindSnapshot.step1_listening;
      case 'decode':
        return mindSnapshot.step2_feelingsAndWorries;
      case 'reframe':
        return mindSnapshot.step3_misunderstandingPoint;
      case 'action':
        return mindSnapshot.step4_respectfulNextStep;
    }
  }

  return (
    <div className="relative w-screen h-screen overflow-hidden flex flex-col bg-[#F5F4FA] text-[#14141F]">
      {/* Soft Studio Vignette Behind PUL */}
      <div
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            'radial-gradient(circle at 50% 44%, rgba(255,255,255,0.96) 0%, rgba(241,239,249,0.68) 46%, rgba(235,233,245,0.52) 100%)',
        }}
      />

      {/* CLEAN TOP HEADER */}
      <header className="relative z-20 shrink-0 h-14 px-5 md:px-10 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="font-display text-xl font-semibold tracking-tight text-[#14141F]">
            PUL
          </span>
          <span className="hidden md:inline-block h-3.5 w-px bg-slate-300/80" />
          <span className="hidden md:inline text-xs font-medium text-[#6C6882]">
            The Bridge
          </span>
        </div>

        <div className="flex items-center gap-2">
          <PWAInstallButton />

          <button
            type="button"
            onClick={() => setShowBridgePanel((v) => !v)}
            className={`hidden md:inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium transition-colors cursor-pointer ${
              showBridgePanel
                ? 'bg-[#14141F] text-white'
                : 'text-[#5A5670] hover:text-[#14141F] hover:bg-white/80'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Bridge</span>
          </button>

          {hasConversation && (
            <button
              type="button"
              onClick={handleRestart}
              aria-label="Reset conversation"
              className="min-h-[40px] min-w-[40px] md:min-h-[32px] md:h-8 md:px-3 inline-flex items-center justify-center gap-1.5 rounded-full text-xs font-medium text-[#5A5670] hover:text-[#14141F] hover:bg-white/80 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Reset</span>
            </button>
          )}
        </div>
      </header>

      {/* QUIET STATIC NETWORK NOTICE */}
      {(!isOnline || isSlowNetwork) && (
        <div className="relative z-20 shrink-0 px-5 flex justify-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-[11px] font-medium text-amber-900">
            <WifiOff className="w-3 h-3" />
            <span>
              {!isOnline
                ? 'Offline — voice needs an internet connection.'
                : 'Slow connection — audio may take a moment.'}
            </span>
          </div>
        </div>
      )}

      {/* =====================================================================
          MAIN STAGE (Desktop 3-column studio | Mobile stacked focus)
         ===================================================================== */}
      <main
        className={`relative z-10 flex-1 min-h-0 flex flex-col md:grid md:px-10 lg:px-14 md:pb-24 md:items-center md:gap-6 ${
          showBridgePanel ? 'md:grid-cols-12' : 'md:grid-cols-12'
        }`}
      >
        {/* DESKTOP LEFT: Chronological Two-Way Dialogue Stream */}
        <aside className="hidden md:flex md:col-span-3 h-full max-h-[62vh] flex-col justify-center">
          <div className="flex flex-col h-full max-h-[58vh]">
            {hasConversation ? (
              <>
                <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200/80">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7D7994]">
                    Conversation
                  </span>
                  <span className="text-[11px] text-[#7D7994]">
                    {turns.length} {turns.length === 1 ? 'turn' : 'turns'}
                  </span>
                </div>
                <div
                  ref={desktopChatScrollRef}
                  className="pul-scroll flex-1 overflow-y-auto space-y-4 pr-3"
                >
                  {turns.map((turn) => (
                    <div
                      key={turn.id}
                      className={
                        turn.role === 'pul'
                          ? 'pl-3 border-l-2 border-sky-400/80'
                          : 'pr-2'
                      }
                    >
                      <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8A86A1] mb-1">
                        {turn.role === 'pul' ? 'PUL' : speakerShortLabel(turn.speaker)}
                      </div>
                      <p
                        className={`text-[13px] leading-relaxed ${
                          turn.role === 'pul'
                            ? 'text-[#14141F] font-medium'
                            : 'text-[#55516B]'
                        }`}
                      >
                        {turn.text}
                      </p>
                    </div>
                  ))}

                  {liveUserDraft && (
                    <div className="pr-2">
                      <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8A86A1] mb-1">
                        {speakerShortLabel(speaker)}
                      </div>
                      <p className="text-[13px] text-[#55516B] leading-relaxed">
                        {liveUserDraft}
                      </p>
                    </div>
                  )}

                  {livePulDraft && (
                    <div className="pl-3 border-l-2 border-sky-400/80">
                      <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-sky-600 mb-1">
                        PUL
                      </div>
                      <p className="text-[13px] text-[#14141F] font-medium leading-relaxed">
                        {livePulDraft}
                      </p>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="space-y-4 pr-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7D7994]">
                  Start a conversation
                </p>
                <div className="flex flex-col items-start gap-2.5">
                  {QUICK_STARTERS.map((starter) => (
                    <button
                      key={starter.label}
                      type="button"
                      onClick={() => void sendLiveTextMessage(starter.prompt)}
                      className="group text-left w-full py-2.5 px-3.5 rounded-xl bg-white/75 hover:bg-white border border-slate-200/75 text-[13px] text-[#2B283D] font-medium flex items-center justify-between transition-colors cursor-pointer"
                    >
                      <span>{starter.label}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#8A86A1] group-hover:text-[#14141F] transition-colors" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* CENTER: LIVING 3D PUL CHARACTER */}
        <section
          className={`relative h-[46vh] min-h-[260px] md:h-[72vh] flex flex-col items-center justify-center shrink-0 ${
            showBridgePanel ? 'md:col-span-6' : 'md:col-span-9'
          }`}
        >
          <div className="w-full h-full">
            <Suspense
              fallback={
                <div className="w-full h-full flex items-center justify-center">
                  <img
                    src="/pwa-192x192.png"
                    alt="PUL"
                    className="w-28 h-28 md:w-36 md:h-36 object-contain opacity-90"
                  />
                </div>
              }
            >
              <PulRobotCanvas
                expressionState={expressionState}
                emotion={currentEmotion}
                reaction={currentReaction}
                speechLevelRef={speechLevelRef}
                speechToneRef={speechToneRef}
                micLevelRef={micLevelRef}
              />
            </Suspense>
          </div>

          {!hasConversation && !isLiveActive ? (
            <div className="hidden md:flex flex-col items-center text-center -mt-3 space-y-1">
              <h1 className="font-display text-2xl font-medium text-[#14141F]">
                Talk freely. Feel heard.
              </h1>
              <p className="text-sm text-[#6C6882]">
                Two-way voice reasoning for students and parents.
              </p>
            </div>
          ) : (
            statusCaption && (
              <p className="text-xs font-medium text-[#6C6882] -mt-3">
                {statusCaption}
              </p>
            )
          )}
        </section>

        {/* DESKTOP RIGHT: Agentic 4-Stage Meaning Bridge Flow */}
        {showBridgePanel && (
          <aside className="hidden md:flex md:col-span-3 h-full max-h-[62vh] flex-col justify-center">
            <div className="flex flex-col h-full max-h-[58vh] pl-2">
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-200/80">
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7D7994]">
                  Reasoning Flow
                </span>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#46425B]">
                  <span
                    className={`w-2 h-2 rounded-full ${emotionDotColor(currentEmotion)}`}
                  />
                  {emotionDisplayName(currentEmotion)}
                </span>
              </div>

              {mindSnapshot.intent && (
                <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-white/80 border border-slate-200/70">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8A86A1]">
                    Focus
                  </div>
                  <div className="text-[13px] font-medium text-[#14141F] mt-0.5">
                    {mindSnapshot.intent}
                  </div>
                </div>
              )}

              <div className="pul-scroll flex-1 overflow-y-auto space-y-3 pr-1">
                {STAGE_ORDER.map((stage, idx) => {
                  const meta = STAGE_LABELS[stage];
                  const detail = getStageDetail(stage);
                  const isActive = hasConversation && stage === mindSnapshot.stage;
                  const isCompleted =
                    hasConversation && (idx < activeStageIndex || Boolean(detail));

                  return (
                    <div
                      key={stage}
                      className={`rounded-xl px-3.5 py-2.5 border transition-colors ${
                        isActive
                          ? 'bg-white border-slate-300 shadow-[0_6px_18px_rgba(20,20,31,0.04)]'
                          : isCompleted
                            ? 'bg-white/65 border-slate-200/75'
                            : 'bg-transparent border-slate-200/50'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[10px] font-semibold tracking-[0.08em] ${
                            isActive
                              ? 'text-[#14141F]'
                              : isCompleted
                                ? 'text-sky-600'
                                : 'text-[#9A96B0]'
                          }`}
                        >
                          {meta.num}
                        </span>
                        <span
                          className={`text-xs font-semibold ${
                            isActive || isCompleted
                              ? 'text-[#14141F]'
                              : 'text-[#7D7994]'
                          }`}
                        >
                          {meta.title}
                        </span>
                      </div>
                      <p
                        className={`text-[12px] leading-relaxed mt-1 ${
                          detail ? 'text-[#3C3852]' : 'text-[#9692AD]'
                        }`}
                      >
                        {detail || meta.fallback}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </aside>
        )}

        {/* MOBILE BELOW PUL: Minimal Copy or Spoken Lines */}
        <section
          ref={mobileScrollRef}
          className="md:hidden flex-1 min-h-0 overflow-y-auto px-6 pb-28 pul-scroll"
        >
          {!hasConversation && !isLiveActive ? (
            <div className="flex flex-col items-center text-center pt-2 space-y-3">
              <div className="space-y-1">
                <h1 className="font-display text-2xl font-medium text-[#14141F]">
                  Talk freely. Feel heard.
                </h1>
                <p className="text-xs text-[#6C6882] max-w-[260px] leading-relaxed">
                  Speak naturally in Urdu or English.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void sendLiveTextMessage(QUICK_STARTERS[0].prompt)}
                  className="text-xs font-medium text-[#14141F] bg-white border border-slate-200/80 px-4 py-2 rounded-full cursor-pointer"
                >
                  3-min full intro
                </button>
                <button
                  type="button"
                  onClick={() => void sendLiveTextMessage(QUICK_STARTERS[1].prompt)}
                  className="text-xs font-medium text-[#55516B] bg-white/80 border border-slate-200/80 px-4 py-2 rounded-full cursor-pointer"
                >
                  Psychology Q&amp;A
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3 pt-2">
              {turns.map((turn) => (
                <p
                  key={turn.id}
                  className={`text-sm leading-relaxed ${
                    turn.role === 'user'
                      ? 'text-[#6C6882] text-right pl-8'
                      : 'text-[#14141F] font-medium pr-6'
                  }`}
                >
                  {turn.text}
                </p>
              ))}

              {liveUserDraft && (
                <p className="text-sm text-[#6C6882] text-right pl-8 leading-relaxed">
                  {liveUserDraft}
                </p>
              )}

              {livePulDraft && (
                <p className="text-sm text-[#14141F] font-medium pr-6 leading-relaxed">
                  {livePulDraft}
                </p>
              )}
            </div>
          )}
        </section>
      </main>

      {/* ERROR NOTICE */}
      {errorNotice && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-40 max-w-md w-[90vw] px-4 py-2.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-center justify-between gap-3">
          <span className="leading-snug">{errorNotice}</span>
          <button
            type="button"
            onClick={() => {
              setErrorNotice(null);
              void handleStartLiveVoice();
            }}
            className="shrink-0 px-3 py-1 rounded-full bg-rose-700 text-white text-[11px] font-medium cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* OPTIONAL KEYBOARD BAR */}
      {showTextInput && (
        <div className="fixed bottom-20 md:bottom-24 left-1/2 -translate-x-1/2 z-40 w-[min(500px,92vw)] bg-white border border-slate-200 rounded-full px-3 py-1.5 shadow-lg flex items-center gap-2">
          <input
            type="text"
            value={typedInput}
            onChange={(e) => setTypedInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && typedInput.trim()) {
                const msg = typedInput;
                setTypedInput('');
                void sendLiveTextMessage(msg);
              }
            }}
            placeholder="Write a message..."
            className="flex-1 bg-transparent px-3 py-2 text-sm text-[#14141F] placeholder:text-[#8E8AA3] focus:outline-none"
          />
          <button
            type="button"
            disabled={!typedInput.trim() || isConnecting}
            onClick={() => {
              const msg = typedInput;
              setTypedInput('');
              void sendLiveTextMessage(msg);
            }}
            className="min-h-[38px] px-4 rounded-full bg-[#14141F] text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            Send
          </button>
        </div>
      )}

      {/* PHONE THUMB BAR (< md) */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#F5F4FA]/95 px-4 py-3 flex items-center gap-2.5 border-t border-slate-200/60">
        <button
          type="button"
          onClick={cyclePerspective}
          className="min-h-[46px] px-3.5 rounded-full bg-white text-xs font-medium text-[#14141F] border border-slate-200/80 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {speakerShortLabel(speaker)}
        </button>

        {!isLiveActive ? (
          <button
            type="button"
            disabled={isConnecting}
            onClick={() => void handleStartLiveVoice()}
            className="flex-1 min-h-[48px] pl-5 pr-2 rounded-full bg-[#14141F] text-white text-sm font-medium inline-flex items-center justify-between active:scale-[0.98] transition-transform cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Mic className="w-4 h-4 text-sky-300" />
              {isConnecting ? 'Connecting...' : 'Talk to PUL'}
            </span>
            <span className="w-8 h-8 rounded-full bg-white text-[#14141F] inline-flex items-center justify-center">
              <ArrowRight className="w-4 h-4" />
            </span>
          </button>
        ) : (
          <div className="flex-1 flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleMicMute}
              className={`flex-1 min-h-[48px] px-4 rounded-full text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer ${
                isMicOn
                  ? 'bg-[#14141F] text-white'
                  : 'bg-white text-[#14141F] border border-slate-200'
              }`}
            >
              {isMicOn ? <Mic className="w-4 h-4 text-sky-300" /> : <MicOff className="w-4 h-4" />}
              {isMicOn ? 'Listening' : 'Muted'}
            </button>
            <button
              type="button"
              onClick={endLiveSession}
              aria-label="End call"
              className="min-h-[48px] min-w-[48px] rounded-full bg-rose-600 text-white inline-flex items-center justify-center cursor-pointer"
            >
              <PhoneOff className="w-4 h-4" />
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setShowTextInput((v) => !v)}
          aria-label="Type message"
          className={`min-h-[46px] min-w-[46px] rounded-full inline-flex items-center justify-center border cursor-pointer ${
            showTextInput
              ? 'bg-[#14141F] text-white border-[#14141F]'
              : 'bg-white text-[#14141F] border-slate-200/80'
          }`}
        >
          <Keyboard className="w-4 h-4" />
        </button>
      </div>

      {/* DESKTOP / LAPTOP FLOATING CONTROL DOCK (>= md) */}
      <div className="hidden md:flex fixed bottom-6 left-1/2 -translate-x-1/2 z-30 items-center gap-2 bg-white rounded-full p-1.5 shadow-[0_14px_40px_rgba(20,20,31,0.08)] border border-slate-200/80">
        {/* Segmented Perspective Selector */}
        <div className="flex items-center bg-slate-100/90 rounded-full p-1">
          {(['student', 'parent', 'both'] as SpeakerRole[]).map((role) => (
            <button
              key={role}
              type="button"
              onClick={() => setSpeaker(role)}
              className={`h-8 px-3.5 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                speaker === role
                  ? 'bg-white text-[#14141F] shadow-sm'
                  : 'text-[#6C6882] hover:text-[#14141F]'
              }`}
            >
              {speakerShortLabel(role)}
            </button>
          ))}
        </div>

        <span className="h-6 w-px bg-slate-200 mx-0.5" />

        {!isLiveActive ? (
          <button
            type="button"
            disabled={isConnecting}
            onClick={() => void handleStartLiveVoice()}
            className="h-10 pl-5 pr-2 rounded-full bg-[#14141F] text-white text-sm font-medium inline-flex items-center gap-4 hover:bg-[#232336] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span className="inline-flex items-center gap-2">
              <Mic className="w-4 h-4 text-sky-300" />
              {isConnecting ? 'Connecting...' : 'Talk to PUL'}
            </span>
            <span className="w-6.5 h-6.5 rounded-full bg-white text-[#14141F] inline-flex items-center justify-center">
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleMicMute}
              className={`h-10 px-4.5 rounded-full text-sm font-medium inline-flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap ${
                isMicOn
                  ? 'bg-[#14141F] text-white'
                  : 'bg-slate-100 text-[#14141F]'
              }`}
            >
              {isMicOn ? <Mic className="w-4 h-4 text-sky-300" /> : <MicOff className="w-4 h-4" />}
              <span>{expressionState === 'speaking' ? 'Speaking' : isMicOn ? 'Listening' : 'Muted'}</span>
              {/* Subtle Static Meter Bar */}
              <span className="w-10 h-1.5 rounded-full bg-white/20 overflow-hidden inline-block">
                <span
                  className="block h-full bg-sky-300 transition-[width] duration-75"
                  style={{ width: `${Math.max(8, Math.round(meterLevel * 100))}%` }}
                />
              </span>
            </button>
            <button
              type="button"
              onClick={endLiveSession}
              className="h-10 px-4 rounded-full bg-rose-600 text-white text-sm font-medium inline-flex items-center gap-1.5 hover:bg-rose-500 transition-colors cursor-pointer whitespace-nowrap"
            >
              <PhoneOff className="w-4 h-4" />
              End
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setShowTextInput((v) => !v)}
          aria-label="Type message"
          className={`h-10 w-10 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer ${
            showTextInput
              ? 'bg-[#14141F] text-white'
              : 'text-[#5A5670] hover:text-[#14141F] hover:bg-slate-100'
          }`}
        >
          <Keyboard className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
