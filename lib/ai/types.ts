export type AiPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

export interface AiContentMessage {
  role: "user" | "model";
  parts: AiPart[];
}

export interface RequestAiJsonOptions {
  systemInstruction: string;
  contents: AiContentMessage[];
  temperature?: number;
  maxOutputTokens?: number;
  dryRunJson?: string;
}
