/**
 * The single door to the Fireworks chat-completions API.
 * - All calls share a global concurrency limit of 8 (the run's wave size).
 * - 429/5xx and network errors are retried with doubling backoff plus jitter.
 * - A reply that fails zod validation gets exactly one re-ask.
 * - Usage counters feed the "usage" events.
 * Never log the API key or a full request body.
 */
import { z, type ZodType } from "zod";
import pLimit from "p-limit";
import { fakeReply, FAKE_MODEL_NAME } from "./fake-model";
import type { UsageSnapshot } from "@/contracts/run";

const API_URL = "https://api.fireworks.ai/inference/v1/chat/completions";
const MAX_TOKENS = 1500;
// 4 tries total: a 429 burst or a short 5xx blip should not fail a whole run,
// but waiting longer than ~4s would stall a live visit.
const MAX_TRIES = 4;
const BASE_DELAY_MS = 400;
// 8 matches the wave size, so one wave never queues behind itself.
const limit = pLimit(8);

export interface CallModelOptions<T> {
  system: string;
  parts: (string | { png: Buffer })[];
  schema: ZodType<T>;
  schemaName: string;
  affinity: string;
}

export interface CallResult<T> {
  value: T;
  model: string;
  usage: { inputTokens: number; outputTokens: number; cachedTokens: number | null };
}

const counters = {
  calls: 0,
  failedCalls: 0,
  retries: 0,
  inputTokens: 0,
  outputTokens: 0,
  cachedTokens: null as number | null,
  models: {} as Record<string, number>,
};

export function getUsage(): UsageSnapshot {
  return {
    calls: counters.calls,
    failedCalls: counters.failedCalls,
    retries: counters.retries,
    inputTokens: counters.inputTokens,
    cachedTokens: counters.cachedTokens,
    outputTokens: counters.outputTokens,
    models: { ...counters.models },
  };
}

/** Tests call this to start each case from a clean slate. */
export function resetUsage(): void {
  counters.calls = 0;
  counters.failedCalls = 0;
  counters.retries = 0;
  counters.inputTokens = 0;
  counters.outputTokens = 0;
  counters.cachedTokens = null;
  counters.models = {};
}

type WirePart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

function toWirePart(part: string | { png: Buffer }): WirePart {
  if (typeof part === "string") return { type: "text", text: part };
  return {
    type: "image_url",
    image_url: { url: `data:image/png;base64,${part.png.toString("base64")}` },
  };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function backoff(attempt: number): number {
  return BASE_DELAY_MS * 2 ** (attempt - 1) + Math.random() * 250;
}

/** Strip markdown code fences some models wrap JSON in. */
function stripFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  return fenced ? fenced[1] : trimmed;
}

/**
 * Parse a reply as JSON. Some routed models wrap the object in a fence, a
 * reasoning block or a sentence; fall back to the span from the first "{" to
 * the last "}". Returns undefined when no JSON object can be read.
 */
export function parseReply(raw: string): unknown {
  const text = stripFences(raw.replace(/<think>[\s\S]*?<\/think>/g, ""));
  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start === -1 || end <= start) return undefined;
    try {
      return JSON.parse(text.slice(start, end + 1));
    } catch {
      return undefined;
    }
  }
}

export async function callModel<T>(opts: CallModelOptions<T>): Promise<CallResult<T>> {
  if (process.env.PEBBLE_FAKE_MODEL === "1") return fakeCall(opts);
  return limit(() => realCall(opts));
}

function fakeCall<T>(opts: CallModelOptions<T>): CallResult<T> {
  const value = opts.schema.parse(fakeReply(opts.schemaName, opts));
  const promptText = [opts.system, ...opts.parts.map((p) => (typeof p === "string" ? p : ""))].join("\n");
  const inputTokens = Math.ceil(promptText.length / 4);
  const outputTokens = 64;
  counters.calls += 1;
  counters.inputTokens += inputTokens;
  counters.outputTokens += outputTokens;
  counters.models[FAKE_MODEL_NAME] = (counters.models[FAKE_MODEL_NAME] ?? 0) + 1;
  return {
    value,
    model: FAKE_MODEL_NAME,
    usage: { inputTokens, outputTokens, cachedTokens: null },
  };
}

class RetryableError extends Error {}

/** A reply that still did not fit its schema after one re-ask. Callers may skip the step that needed it. */
export class ModelReplyError extends Error {}

/**
 * Models often run a few characters past a maxLength, or one item past a
 * maxItems. Those replies are right in substance, so trim the offending
 * strings and arrays to their limits and keep them, rather than spending a
 * re-ask. Returns the repaired copy, or null when other issues remain.
 */
export function trimToFit(value: unknown, issues: readonly z.core.$ZodIssue[]): unknown | null {
  if (issues.length === 0) return null;
  const copy = structuredClone(value) as Record<string | number, unknown>;
  for (const issue of issues) {
    if (issue.code !== "too_big" || (issue.origin !== "string" && issue.origin !== "array")) return null;
    const path = issue.path as (string | number)[];
    if (path.length === 0) return null;
    let parent: Record<string | number, unknown> = copy;
    for (const key of path.slice(0, -1)) {
      const next = parent[key as string];
      if (typeof next !== "object" || next === null) return null;
      parent = next as Record<string | number, unknown>;
    }
    const leaf = path[path.length - 1] as string;
    const current = parent[leaf];
    // An earlier issue may have trimmed an array and dropped this item; there is
    // nothing left to trim there, and the rest of the issues still apply.
    if (current === undefined) continue;
    const max = Number(issue.maximum);
    if (typeof current === "string") parent[leaf] = trimAtWord(current, max);
    else if (Array.isArray(current)) parent[leaf] = current.slice(0, max);
    else return null;
  }
  return copy;
}

/**
 * Cuts text to at most `max` characters at the last whole word, so a trimmed
 * role or title never ends in half a word ("for their 8-year-"). Trailing
 * dashes, commas and similar are dropped too.
 */
export function trimAtWord(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max + 1);
  const space = cut.lastIndexOf(" ");
  // Fall back to a hard cut when the text has no space in a useful place.
  const head = space > max / 2 ? cut.slice(0, space) : text.slice(0, max);
  return head.replace(/[\s\-–—,;:(/]+$/, "");
}

/**
 * Validate a reply, trimming over-long strings and arrays to fit. Zod reports
 * nested issues one level at a time (an over-long array before its over-long
 * items), so trimming runs in a few rounds.
 */
export function fitToSchema<T>(schema: z.ZodType<T>, value: unknown): z.ZodSafeParseResult<T> {
  let result = schema.safeParse(value);
  let current = value;
  for (let round = 0; round < 3 && !result.success; round++) {
    const repaired = trimToFit(current, result.error.issues);
    if (repaired === null) break;
    current = repaired;
    result = schema.safeParse(current);
  }
  return result;
}

async function realCall<T>(opts: CallModelOptions<T>): Promise<CallResult<T>> {
  const key = process.env.FIREWORKS_API_KEY;
  if (!key) throw new Error("FIREWORKS_API_KEY is not set; cannot call the model");

  const wireSchema = z.toJSONSchema(opts.schema);
  const baseMessages: unknown[] = [
    { role: "system", content: opts.system },
    { role: "user", content: opts.parts.map(toWirePart) },
  ];
  let messages = baseMessages;
  let reasked = false;

  for (let attempt = 1; ; attempt++) {
    const body = {
      model: process.env.FIREWORKS_MODEL ?? "auto",
      max_tokens: MAX_TOKENS,
      response_format: { type: "json_schema", json_schema: { name: opts.schemaName, schema: wireSchema } },
      messages,
    };
    try {
      const res = await fetch(API_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          "x-session-affinity": opts.affinity,
        },
        body: JSON.stringify(body),
        // A hung call must not freeze a visit forever; 90 s is far above any
        // sane vision reply yet short enough to fail a wave in minutes.
        signal: AbortSignal.timeout(90_000),
      });
      if (res.status === 429 || res.status >= 500) {
        throw new RetryableError(`Fireworks returned ${res.status}`);
      }
      if (!res.ok) {
        throw new Error(`Fireworks returned ${res.status}`);
      }
      const json = (await res.json()) as {
        model?: string;
        choices?: { message?: { content?: string } }[];
        usage?: {
          prompt_tokens?: number;
          completion_tokens?: number;
          prompt_tokens_details?: { cached_tokens?: number | null };
        };
      };
      const raw = json.choices?.[0]?.message?.content ?? "";
      const parsed = parseReply(raw);
      const validated = parsed === undefined ? null : fitToSchema(opts.schema, parsed);
      if (!validated || !validated.success) {
        if (!reasked) {
          reasked = true;
          counters.retries += 1;
          const problem =
            parsed === undefined
              ? "the reply was not valid JSON"
              : validated?.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ").slice(0, 300);
          messages = [
            ...messages,
            { role: "assistant", content: raw.slice(0, 2000) },
            { role: "user", content: `That answer did not fit the schema (${problem}). Reply again with valid JSON only.` },
          ];
          continue;
        }
        const issues =
          parsed === undefined
            ? `not valid JSON: ${JSON.stringify(raw.slice(0, 160))}`
            : validated?.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ").slice(0, 500);
        throw new ModelReplyError(`Model reply for ${opts.schemaName} failed schema validation twice (${issues})`);
      }
      const model = json.model ?? "unknown";
      counters.calls += 1;
      counters.inputTokens += json.usage?.prompt_tokens ?? 0;
      counters.outputTokens += json.usage?.completion_tokens ?? 0;
      const cached = json.usage?.prompt_tokens_details?.cached_tokens;
      if (cached != null) counters.cachedTokens = (counters.cachedTokens ?? 0) + cached;
      counters.models[model] = (counters.models[model] ?? 0) + 1;
      return {
        value: validated.data,
        model,
        usage: {
          inputTokens: json.usage?.prompt_tokens ?? 0,
          outputTokens: json.usage?.completion_tokens ?? 0,
          cachedTokens: cached ?? null,
        },
      };
    } catch (err) {
      if (err instanceof RetryableError && attempt < MAX_TRIES) {
        counters.retries += 1;
        await delay(backoff(attempt));
        continue;
      }
      counters.failedCalls += 1;
      throw err instanceof Error ? err : new Error(String(err));
    }
  }
}
