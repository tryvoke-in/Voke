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
  const rawModels = [
    ...(options.modelName ? [options.modelName] : []),
    'gemini-flash-lite-latest',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash',
    'gemini-3.8-flash',
    'gemini-flash-latest'
  ];
  // Filter out deprecated models like 2.5-flash, 1.5-flash, 2.0-flash
  const modelsToTry = [...new Set(rawModels)].filter(
    m => !m.includes('2.5-flash') && !m.includes('1.5-flash') && !m.includes('2.0-flash')
  );

  let allErrors: string[] = [];

  // 1. Try Google Gemini models in sequence
  for (const currentModel of modelsToTry) {
    let currentKeyIndex = 0;
    while (currentKeyIndex < keys.length) {
      const apiKey = keys[currentKeyIndex];
      try {
        const payload: any = {
          contents: options.geminiContents,
          systemInstruction: { parts: [{ text: options.systemPrompt }] },
          generationConfig: {
            temperature: options.temperature ?? 0.6,
            thinkingConfig: { thinkingBudget: 0 }
          },
        };

        if (options.responseSchema) {
          payload.generationConfig.responseMimeType = 'application/json';
          payload.generationConfig.responseSchema = options.responseSchema;
        }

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
        allErrors.push('[' + currentModel + ' Key ' + currentKeyIndex + '] ' + response.status + ': ' + errorText.substring(0, 200));

        // 404 indicates the model identifier does not exist or is deprecated — switch model immediately
        if (response.status === 404) {
          break;
        }

        // For other status codes (429 rate limit, 503 high demand, 500 server error), fail over to next API key
        currentKeyIndex++;
      } catch (err: any) {
        allErrors.push('[' + currentModel + ' Key ' + currentKeyIndex + '] Exception: ' + err.message);
        currentKeyIndex++;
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
