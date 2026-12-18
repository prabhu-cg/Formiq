import type { ZodType } from "zod";
import type { AIProvider, ProviderRequest, TaskName } from "./types";
import { ProviderError } from "./types";

export class OutputValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OutputValidationError";
  }
}

export interface RunOptions<T> {
  provider: AIProvider;
  task: TaskName;
  system: string;
  user: string;
  input: unknown;
  schema: ZodType<T>;
  timeoutMs: number;
  maxRetries: number;
  maxTokens?: number;
  temperature?: number;
  sleep?: (ms: number) => Promise<void>;
}

export interface RunResult<T> {
  data: T;
  attempts: number;
  usage: { inputTokens: number; outputTokens: number };
}

/** Pull the first balanced JSON object out of a model reply (tolerates code fences and chatter). */
export function extractJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(t);
  } catch {
    /* fall through to scan */
  }
  const start = t.indexOf("{");
  if (start === -1) throw new OutputValidationError("No JSON object found in model output.");
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < t.length; i++) {
    const c = t[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) {
      try {
        return JSON.parse(t.slice(start, i + 1));
      } catch {
        throw new OutputValidationError("Model output contained malformed JSON.");
      }
    }
  }
  throw new OutputValidationError("Model output JSON was truncated.");
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Run one AI task: call the provider with a hard timeout, retry transient failures with backoff,
 * validate output with Zod, and make a single repair attempt when the output is invalid.
 */
export async function runTask<T>(o: RunOptions<T>): Promise<RunResult<T>> {
  const sleep = o.sleep ?? defaultSleep;
  const usage = { inputTokens: 0, outputTokens: 0 };
  let attempts = 0;
  let repairNote: string | null = null;
  let transientFailures = 0;

  for (;;) {
    attempts++;
    const req: ProviderRequest = {
      task: o.task,
      system: o.system,
      user: repairNote ? `${o.user}\n\nYour previous reply was rejected: ${repairNote}\nReply again with ONLY a valid JSON object that matches the schema.` : o.user,
      input: o.input,
      maxTokens: o.maxTokens ?? 4096,
      temperature: o.temperature ?? 0.2,
    };
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), o.timeoutMs);
    try {
      const res = await o.provider.complete(req, ctrl.signal);
      usage.inputTokens += res.usage?.inputTokens ?? 0;
      usage.outputTokens += res.usage?.outputTokens ?? 0;
      let parsed: unknown;
      try {
        parsed = extractJson(res.text);
      } catch (e) {
        throw new OutputValidationError((e as Error).message);
      }
      const v = o.schema.safeParse(parsed);
      if (!v.success) {
        const issue = v.error.issues[0];
        throw new OutputValidationError(`Schema mismatch at "${issue.path.join(".") || "(root)"}": ${issue.message}`);
      }
      return { data: v.data, attempts, usage };
    } catch (e) {
      if (e instanceof OutputValidationError) {
        if (repairNote !== null) throw e; // one repair attempt only
        repairNote = e.message;
        continue;
      }
      if (e instanceof ProviderError && e.retryable && transientFailures < o.maxRetries) {
        transientFailures++;
        await sleep(300 * 2 ** (transientFailures - 1));
        continue;
      }
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }
}
