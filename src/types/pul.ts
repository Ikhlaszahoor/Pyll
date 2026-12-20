export type SpeakerRole = 'student' | 'parent' | 'both';

export type PulEmotion =
  | 'Concern'
  | 'Empathic sadness'
  | 'Hope'
  | 'Calm neutrality';

export type PulReaction =
  | 'calm'
  | 'wave'
  | 'smile'
  | 'laugh'
  | 'cry'
  | 'concern'
  | 'hope'
  | 'think';

export type BridgeStage = 'listen' | 'decode' | 'reframe' | 'action';

export type RobotExpressionState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'concern'
  | 'empathy'
  | 'hope'
  | 'speaking';

export type EmotionIntensity = 'Low' | 'Moderate' | 'High';

export interface PulAppraisal {
  emotion: PulEmotion;
  intensity: EmotionIntensity;
  trigger: string;
  cognitiveAppraisal: string;
}

export interface PulMotivationState {
  sdtAutonomy: string;
  sdtRelatedness: string;
  maslowBelonging: string;
}

export interface MeaningBridgeSteps {
  step1_listening: string;
  step2_feelingsAndWorries: string;
  step3_misunderstandingPoint: string;
  step4_respectfulNextStep: string;
}

export interface PulMindSnapshot {
  emotion: PulEmotion;
  reaction: PulReaction;
  intensity: EmotionIntensity;
  stage: BridgeStage;
  intent: string;
  trigger: string;
  step1_listening: string;
  step2_feelingsAndWorries: string;
  step3_misunderstandingPoint: string;
  step4_respectfulNextStep: string;
}

export interface PulAgentResponse {
  reply: string;
  appraisal: PulAppraisal;
  motivation: PulMotivationState;
  meaningBridge: MeaningBridgeSteps;
  humilityCheckUsed: boolean;
  audioBase64?: string;
  audioMimeType?: string;
  audioWarning?: string;
}

export interface ChatTurn {
  id: string;
  role: 'user' | 'pul';
  speaker?: SpeakerRole;
  text: string;
  agentState?: PulAgentResponse;
  timestamp: string;
}
