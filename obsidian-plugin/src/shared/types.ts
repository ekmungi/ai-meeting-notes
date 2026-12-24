/** A saved combination of meeting type + template + stakeholders for one-click setup. */
export interface MeetingPreset {
  name: string;
  meetingType: string;
  templatePath: string;
  participants: string[];
}

/**
 * Streaming speech models AssemblyAI currently accepts, mapped to the label
 * shown in settings. Diarization and keyterm prompting work on ALL of these,
 * but the 3.7 realtime model bills speaker labels as a separate add-on, so
 * its label carries both figures.
 *
 * AssemblyAI deprecated the three older models on 2026-11-17 and plans to
 * retire them in February 2027, after which it routes their names to a 3.7
 * model. They stay selectable until then because they still work and cost
 * less; each label says so, so nobody is surprised when the price changes.
 *
 * The retired "u3-rt-pro" alias is deliberately absent: it was withdrawn on
 * 2026-09-02 and silently redirected to the 3x-pricier universal-3-5-pro.
 */
export const SPEECH_MODELS = {
  "assemblyai-stt-3-7-realtime": "AssemblyAI-STT-3.7 Realtime - $0.30/hr, speaker labels +$0.12/hr (32 languages)",
  "universal-streaming-english": "English - $0.15/hr (default; deprecated, retires Feb 2027)",
  "universal-streaming-multilingual": "Multilingual - $0.15/hr (EN, ES, DE, FR, PT, IT; deprecated, retires Feb 2027)",
  "universal-3-5-pro": "Universal-3.5 Pro - $0.45/hr (18 languages; deprecated, retires Feb 2027)",
} as const;

/** A speech model identifier accepted by the v3 streaming endpoint. */
export type SpeechModel = keyof typeof SPEECH_MODELS;

/** Plugin settings stored in Obsidian's plugin data (D024: independent client). */
export interface MeetingNotesSettings {
  assemblyaiApiKey: string;
  timestampMode: "none" | "local_time" | "elapsed";
  endpointing: "aggressive" | "balanced" | "conservative" | "very_conservative";
  /** Streaming model sent as `speech_model`; sets both accuracy and price. */
  speechModel: SpeechModel;
  outputFolder: string;
  transcriptFolder: string;
  showPartials: boolean;
  disclaimerAccepted: boolean;
  meetingTypes: string[];
  meetingTemplatePath: string;
  mergeTranscriptOnStop: boolean;
  silenceTimerSeconds: number;
  recordWav: boolean;
  enableDiarization: boolean;
  floatingIndicatorPosition: "top-right" | "center-right" | "bottom-left";
  stakeholdersFolder: string;
  /** Vault path of the note copied into a stakeholder note added from the picker; "" = empty note. */
  stakeholderTemplatePath: string;
  meetingTypeTemplates: Record<string, string>;
  meetingPresets: MeetingPreset[];
  /** Device ID of the microphone input; "default" = system default. */
  micDeviceId: string;
  /** Human-readable label stored to re-match after Bluetooth ID changes. */
  micDeviceLabel: string;
  /** Whether to capture system audio (loopback) in addition to the microphone. */
  captureSystemAudio: boolean;
  /** Comma/newline-separated terms (names, jargon) to boost in transcription. */
  keyTerms: string;
}

export const DEFAULT_SETTINGS: MeetingNotesSettings = {
  assemblyaiApiKey: "",
  timestampMode: "elapsed",
  endpointing: "balanced",
  speechModel: "universal-streaming-english",
  outputFolder: "Meetings",
  transcriptFolder: "",
  showPartials: true,
  disclaimerAccepted: false,
  meetingTypes: ["One to One", "Standup", "Weekly Sync", "Design Review", "Interview", "All Hands"],
  meetingTemplatePath: "",
  mergeTranscriptOnStop: false,
  silenceTimerSeconds: 15,
  recordWav: false,
  enableDiarization: true,
  floatingIndicatorPosition: "top-right",
  stakeholdersFolder: "",
  stakeholderTemplatePath: "",
  meetingTypeTemplates: {},
  meetingPresets: [],
  micDeviceId: "default",
  micDeviceLabel: "",
  captureSystemAudio: true,
  keyTerms: "",
};

/** WebSocket transcript message; consumed by the transcript view. */
export interface TranscriptMessage {
  type: "transcript";
  text: string;
  is_partial: boolean;
  timestamp_start: number;
  timestamp_end: number;
  speaker: string | null;
  /** Source turn_order, used to match SpeakerRevision corrections (ISS-011). */
  turn_order: number | null;
}
