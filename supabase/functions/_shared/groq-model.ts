/**
 * The Groq chat model every function uses, in one place so the next retirement
 * is a one-line change. https://console.groq.com/docs/deprecations
 */
export const GROQ_MODEL = "openai/gpt-oss-120b";

/**
 * gpt-oss reasons before it answers, and that thinking counts toward the
 * completion token limit. Keep it short and leave it out of the response.
 */
export const GROQ_REASONING = { reasoning_effort: "low", include_reasoning: false } as const;
