let roundRobinCounter = 0;

export function getGeminiApiKeys(): string[] {
  const dynamicKeysStr = Deno.env.get('GEMINI_API_KEYS') || '';
  const dynamicKeys = dynamicKeysStr.split(',').map(k => k.trim()).filter(k => k.length > 0);
  const proKey = Deno.env.get('PRO_INTERVIEW_GEMINI_KEY') || Deno.env.get('GOOGLE_API_KEY_PRO') || '';
  const primaryKey = Deno.env.get('GOOGLE_API_KEY') || '';

  const keys: string[] = [...dynamicKeys];
  if (proKey && !keys.includes(proKey)) keys.push(proKey);
  if (primaryKey && !keys.includes(primaryKey)) keys.push(primaryKey);

  return keys;
}

export interface GeminiPipelineOptions {
  modelName?: string;
  geminiContents: any[];
  systemPrompt: string;
  responseSchema?: any;
  temperature?: number;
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
  const startOffset = keys.length > 0 ? (roundRobinCounter++ % keys.length) : 0;

  // 1. Try Google Gemini models in sequence, load-shifting across configured keys via round-robin
  for (const currentModel of modelsToTry) {
    const isFlashLite = currentModel.includes('flash-lite');
    for (let attempt = 0; attempt < keys.length; attempt++) {
      const keyIdx = (startOffset + attempt) % keys.length;
      const apiKey = keys[keyIdx];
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
        const timeoutId = setTimeout(() => controller.abort(), 5000);

        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal
        });
        clearTimeout(timeoutId);

        if (response.ok) {
          if (isStream) {
            return {
              ok: true,
              status: response.status,
              stream: response.body,
              providerInfo: { provider: 'Google Gemini', model: currentModel, apiLabel: '(' + currentModel + ')' }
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
            providerInfo: { provider: 'Google Gemini', model: currentModel, apiLabel: '(' + currentModel + ')' }
          };
        }

        const errorText = await response.text();
        allErrors.push('[' + currentModel + ' Key ' + keyIdx + '] ' + response.status + ': ' + errorText.substring(0, 200));

        // 404 (deprecated), 400 (model-specific schema/config), and 503 (upstream model overload)
        // affect all keys on the same model — switch to the next model immediately instead of wasting 25s+
        if (response.status === 404 || response.status === 400 || response.status === 503) {
          break;
        }

        // For per-key issues (429 rate limit, 401/403 key/billing, 500), rotate immediately to next API key
      } catch (err: any) {
        allErrors.push('[' + currentModel + ' Key ' + keyIdx + '] Exception: ' + err.message);
        // On timeout (AbortError), move to next faster model right away rather than timing out across all keys
        if (err?.name === 'AbortError') {
          break;
        }
      }
    }
  }

  // 2. Fallback to Groq (llama-3.3-70b-versatile) if all Gemini models/keys fail
  const groqKey = Deno.env.get("GROQ_API_KEY") || Deno.env.get("GROQ_KEY_1") || Deno.env.get("GROQ_KEY_2") || Deno.env.get("GROQ_KEY_3");
  if (groqKey) {
    try {
      console.warn("[gemini-pipeline] All Gemini models failed, attempting Groq fallback...");
      const groqMessages = [
        { role: "system", content: options.systemPrompt },
        ...options.geminiContents.map(c => ({
          role: c.role === 'model' ? 'assistant' : 'user',
          content: c.parts?.map((p: any) => p.text).join('\n') || ''
        }))
      ];
      const groqRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${groqKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          messages: groqMessages,
          temperature: options.temperature ?? 0.6,
          stream: isStream,
          ...(options.responseSchema ? { response_format: { type: "json_object" } } : {})
        })
      });

      if (groqRes.ok) {
        if (isStream) {
          return {
            ok: true,
            status: 200,
            stream: groqRes.body,
            providerInfo: { provider: 'Groq', model: 'llama-3.3-70b-versatile', apiLabel: '(llama-3.3-70b)' }
          };
        }
        const groqData = await groqRes.json();
        const aiContent = groqData.choices?.[0]?.message?.content || "";
        return {
          ok: true,
          status: 200,
          data: groqData,
          aiContent,
          modelName: "llama-3.3-70b-versatile",
          providerInfo: { provider: 'Groq', model: 'llama-3.3-70b-versatile', apiLabel: '(llama-3.3-70b)' }
        };
      } else {
        const groqErrText = await groqRes.text();
        allErrors.push(`[Groq Fallback] ${groqRes.status}: ${groqErrText.substring(0, 150)}`);
      }
    } catch (groqErr: any) {
      allErrors.push(`[Groq Fallback Exception] ${groqErr.message}`);
    }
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
