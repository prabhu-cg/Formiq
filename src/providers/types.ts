export type TaskName = "analyze" | "questions" | "blueprint" | "refine" | "quality";

export interface ProviderRequest {
  task: TaskName;
  system: string;
  user: string;
  /** Structured copy of the task input. Only the mock provider reads this; live providers ignore it. */
  input: unknown;
  maxTokens: number;
  temperature: number;
}

export interface ProviderResponse {
  /** Raw model text, expected to be a single JSON document. */
  text: string;
  usage?: { inputTokens?: number; outputTokens?: number };
}

export interface AIProvider {
  readonly name: string;
  readonly kind: "mock" | "live";
  readonly model?: string;
  complete(req: ProviderRequest, signal: AbortSignal): Promise<ProviderResponse>;
}

export type ProviderErrorCode = "timeout" | "rate_limited" | "upstream" | "auth" | "bad_response" | "network";

export class ProviderError extends Error {
  constructor(
    public readonly code: ProviderErrorCode,
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = "ProviderError";
  }
  get retryable(): boolean {
    return this.code === "timeout" || this.code === "rate_limited" || this.code === "network" || (this.code === "upstream" && (this.status ?? 500) >= 500);
  }
}
