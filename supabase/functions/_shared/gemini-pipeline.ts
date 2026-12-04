import { callGroqWithRotation } from "./groq-key-pool.ts";

let roundRobinCounter = crypto.getRandomValues(new Uint32Array(1))[0];
const geminiCooldownUntil = new Map<string, number>();

function markGeminiKeyCooldown(apiKey: string, durationMs: number): void {
  if (!apiKey || durationMs <= 0) return;
  const nextUntil = Date.now() + durationMs;
  const prevUntil = geminiCooldownUntil.get(apiKey) || 0;
  if (nextUntil > prevUntil) {
    geminiCooldownUntil.set(apiKey, nextUntil);
  }
}

function isGeminiKeyInCooldown(apiKey: string): boolean {
  const until = geminiCooldownUntil.get(apiKey);
  if (!until) return false;
  if (Date.now() >= until) {
    geminiCooldownUntil.delete(apiKey);
    return false;
  }
  return true;
}

export function getGeminiApiKeys(): string[] {
  const dynamicKeysStr = Deno.env.get('GEMINI_API_KEYS') || '';
  const dynamicKeys = dynamicKeysStr.split(',').map(k => k.trim()).filter(k => k.length > 0);
  const proKey = Deno.env.get('PRO_INTERVIEW_GEMINI_KEY') || Deno.env.get('GOOGLE_API_KEY_PRO') || '';
  const primaryKey = Deno.env.get('GOOGLE_API_KEY') || '';
  const fallbackKey = Deno.env.get('GEMINI_API_KEY_FALLBACK') || '';

  const keys: string[] = [];
  for (const k of [...dynamicKeys, proKey, primaryKey, fallbackKey]) {
    const clean = k.trim();
    if (clean && !keys.includes(clean)) keys.push(clean);
  }

  return keys;
}

export interface GeminiPipelineOptions {
  modelName?: string;
  geminiContents: any[];
  systemPrompt: string;
  responseSchema?: any;
  temperature?: number;
  wallBudgetMs?: number;
  perRequestTimeoutMs?: number;
}

export interface GeminiPipelineResult {
  ok: boolean;
  status: number;
  data?: any;
  aiContent?: string;
  stream?: any;
  errorText?: string;
  providerInfo?: any;
  usageMetadata?: any;
  modelName?: string;
}

export async function callGeminiPipeline(options: GeminiPipelineOptions, isStream = false): Promise<GeminiPipelineResult> {
  const keys = getGeminiApiKeys();
  // Prefer fast flash-lite models that reliably respond in <1.5s without 503 high-demand spikes
  const rawModels = [
    'gemini-3.5-flash-lite',
    'gemini-flash-lite-latest',
    ...(options.modelName ? [options.modelName] : []),
    'gemini-3.8-flash',
    'gemini-3.5-flash',
    'gemini-flash-latest'
  ];
  // Filter out deprecated models like 2.5-flash, 1.5-flash, 2.0-flash
  const modelsToTry = [...new Set(rawModels)].filter(
    m => !m.includes('2.5-flash') && !m.includes('1.5-flash') && !m.includes('2.0-flash')
  );

  let allErrors: string[] = [];
  const pipelineStartMs = Date.now();
  const MAX_GEMINI_WALL_MS = options.wallBudgetMs ?? 9000; // 9s default for voice turns; callers like batch eval pass higher budget
  const PER_REQ_TIMEOUT_MS = options.perRequestTimeoutMs ?? 4000;
  const startOffset = keys.length > 0 ? (roundRobinCounter++ % keys.length) : 0;
  const rotatedIndices = Array.from({ length: keys.length }, (_, i) => (startOffset + i) % keys.length);
  const healthyKeyIndices = rotatedIndices.filter(idx => !isGeminiKeyInCooldown(keys[idx]));
  const cooldownKeyIndices = rotatedIndices.filter(idx => isGeminiKeyInCooldown(keys[idx]));
  // Cap per-model attempts so one degraded model doesn't burn the entire wall budget
  const orderedKeyIndices = [...healthyKeyIndices, ...cooldownKeyIndices].slice(0, Math.max(2, Math.min(keys.length, 4)));

  // 1. Try Google Gemini models in sequence, load-shifting across configured healthy keys first
  for (const currentModel of modelsToTry) {
    if (Date.now() - pipelineStartMs >= MAX_GEMINI_WALL_MS) {
      allErrors.push(`[gemini-budget] Reached ${MAX_GEMINI_WALL_MS}ms budget; failing over to Groq pool`);
      break;
    }
    const isFlashLite = currentModel.includes('flash-lite');
    for (const keyIdx of orderedKeyIndices) {
      const remainingMs = MAX_GEMINI_WALL_MS - (Date.now() - pipelineStartMs);
      if (remainingMs <= 800) break;
      const apiKey = keys[keyIdx];
      let timeoutId: number | undefined;
      try {
        const generationConfig: any = {
          temperature: options.temperature ?? 0.6,
        };
        // flash-lite models reject thinkingConfig with 400 INVALID_ARGUMENT
        if (!isFlashLite) {
          generationConfig.thinkingConfig = { thinkingBudget: 0 };
        }
        if (options.responseSchema) {
          generationConfig.responseMimeType = 'application/json';
          generationConfig.responseSchema = options.responseSchema;
        }

        const payload: any = {
          contents: options.geminiContents,
          systemInstruction: { parts: [{ text: options.systemPrompt }] },
          generationConfig,
        };

        const endpoint = isStream ? 'streamGenerateContent?alt=sse' : 'generateContent';
        const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + currentModel + ':' + endpoint + (isStream ? '&key=' : '?key=') + apiKey;

        const controller = new AbortController();
        timeoutId = setTimeout(() => controller.abort(), Math.min(PER_REQ_TIMEOUT_MS, remainingMs));

        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal
        });
        clearTimeout(timeoutId);
        timeoutId = undefined;

        if (response.ok) {
          if (isStream) {
            return {
              ok: true,
              status: response.status,
              stream: response.body,
              providerInfo: { provider: 'Google Gemini', model: currentModel, apiLabel: `(${currentModel} • key ${keyIdx + 1})` }
            };
          }
          const data = await response.json();
          let aiContent = "";
          if (data.candidates && data.candidates[0]?.content?.parts) {
            const parts = data.candidates[0].content.parts;
            const textPart = parts.find((p: any) => !p.thought && p.text) || parts[parts.length - 1];
            aiContent = textPart?.text || "";
          }
          return {
            ok: true,
            status: response.status,
            data,
            aiContent,
            usageMetadata: data.usageMetadata || null,
            modelName: currentModel,
            providerInfo: { provider: 'Google Gemini', model: currentModel, apiLabel: `(${currentModel} • key ${keyIdx + 1})` }
          };
        }

        const errorText = await response.text();
        allErrors.push('[' + currentModel + ' Key ' + keyIdx + '] ' + response.status + ': ' + errorText.substring(0, 200));

        // 404 (deprecated) and 400 (model-specific schema/config) apply across keys for this model
        if (response.status === 404 || response.status === 400 || response.status === 503) {
          break;
        }

        // Cool down failed/throttled keys so concurrent users bypass them immediately
        if (response.status === 401 || response.status === 403) {
          markGeminiKeyCooldown(apiKey, 300_000);
        } else if (response.status === 429) {
          markGeminiKeyCooldown(apiKey, 60_000);
        } else if (response.status >= 500) {
          markGeminiKeyCooldown(apiKey, 15_000);
        }
      } catch (err: any) {
        if (timeoutId !== undefined) clearTimeout(timeoutId);
        allErrors.push('[' + currentModel + ' Key ' + keyIdx + '] Exception: ' + err.message);
        // Cool down timed-out/errored key and rotate immediately to the next Gemini key
        markGeminiKeyCooldown(apiKey, 15_000);
      }
    }
  }

  // 2. Fallback to load-balanced Groq pool (llama-3.3-70b-versatile) across ALL configured Groq keys
  try {
    console.warn("[gemini-pipeline] All Gemini models failed, attempting load-balanced Groq pool fallback...");
    const groqMessages = [
      { role: "system", content: options.systemPrompt },
      ...options.geminiContents.map(c => ({
        role: c.role === 'model' ? 'assistant' : 'user',
        content: c.parts?.map((p: any) => p.text).join('\n') || ''
      }))
    ];
    const groqRes = await callGroqWithRotation({
      model: "llama-3.3-70b-versatile",
      messages: groqMessages,
      temperature: options.temperature ?? 0.6,
      stream: isStream,
      responseFormatJson: Boolean(options.responseSchema),
    });

    if (groqRes.ok) {
      const keyNum = (groqRes.keyIndex ?? 0) + 1;
      if (isStream) {
        return {
          ok: true,
          status: 200,
          stream: groqRes.stream,
          providerInfo: { provider: 'Groq', model: 'llama-3.3-70b-versatile', apiLabel: `(llama-3.3-70b • groq_${keyNum})` }
        };
      }
      return {
        ok: true,
        status: 200,
        data: groqRes.data,
        aiContent: groqRes.aiContent || "",
        modelName: "llama-3.3-70b-versatile",
        providerInfo: { provider: 'Groq', model: 'llama-3.3-70b-versatile', apiLabel: `(llama-3.3-70b • groq_${keyNum})` }
      };
    }
    allErrors.push(...groqRes.errors);
  } catch (groqErr: any) {
    allErrors.push(`[Groq Fallback Exception] ${groqErr.message}`);
  }

  return {
    ok: false,
    status: 500,
    errorText: 'Pipeline failed: ' + JSON.stringify(allErrors)
  };
}

export async function streamGeminiPipeline(options: GeminiPipelineOptions): Promise<GeminiPipelineResult> {
  return callGeminiPipeline(options, true);
}
