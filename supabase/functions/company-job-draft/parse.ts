/**
 * Reads the JSON object out of an AI reply. Models sometimes wrap it in a code fence or a
 * sentence, or put real line breaks inside a string, which JSON.parse rejects.
 */
export function parseAiJson(raw: string): any {
  const body = raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1);
  return JSON.parse(body.replace(/"(?:[^"\\]|\\[\s\S])*"/g, (text) =>
    // deno-lint-ignore no-control-regex
    text.replace(/[\u0000-\u001f]/g, (c) => JSON.stringify(c).slice(1, -1))));
}
