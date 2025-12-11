export interface Medication {
  name: string;
  dosage: string;
  frequency: string;
  notes: string;
}

export interface GlossaryItem {
  term: string;
  definition: string;
}

export interface MedicalReport {
  id: string;
  date: string;
  language: string; // To know which voice to use for TTS
  inputType: 'audio' | 'image' | 'both'; // Track the source
  summary: string;
  medicationSchedule: Medication[];
  dos: string[];
  donts: string[];
  warningSigns: string[];
  followUpQuestions: string[];
  glossary: GlossaryItem[];
}

export interface PatientProfile {
  name: string;
  age: string;
  conditions: string;
  allergies: string;
}

export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

export enum AppState {
  IDLE = 'IDLE',
  RECORDING = 'RECORDING',
  PROCESSING = 'PROCESSING',
  RESULTS = 'RESULTS',
  ERROR = 'ERROR',
  HISTORY = 'HISTORY',
  CHAT = 'CHAT'
}

export const SUPPORTED_LANGUAGES = [
  { code: 'en', name: 'English', voiceCode: 'en-US' },
  { code: 'es', name: 'Spanish (Español)', voiceCode: 'es-ES' },
  { code: 'fr', name: 'French (Français)', voiceCode: 'fr-FR' },
  { code: 'hi', name: 'Hindi (हिंदी)', voiceCode: 'hi-IN' },
  { code: 'bn', name: 'Bengali (বাংলা)', voiceCode: 'bn-IN' },
  { code: 'zh', name: 'Chinese (中文)', voiceCode: 'zh-CN' },
  { code: 'de', name: 'German (Deutsch)', voiceCode: 'de-DE' },
  { code: 'ja', name: 'Japanese (日本語)', voiceCode: 'ja-JP' },
];