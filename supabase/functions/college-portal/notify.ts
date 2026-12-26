/** Emails through Resend. Without RESEND_API_KEY nothing is sent and booking still works. */
export interface Mail {
  send(to: string, subject: string, lines: string[], link?: string, at?: string): Promise<string | null>;
  cancel(id: string): Promise<void>;
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function createMail(key: string | undefined, from: string): Mail {
  const call = async (path: string, body?: unknown) => {
    if (!key) return null;
    try {
      const res = await fetch(`https://api.resend.com/${path}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) console.warn("[college-portal] email:", res.status, await res.text());
      return res.ok ? await res.json() : null;
    } catch (err) {
      console.warn("[college-portal] email:", (err as Error).message);
      return null;
    }
  };
  return {
    async send(to, subject, lines, link, at) {
      const html = lines.map((l) => `<p>${escape(l)}</p>`).join("") +
        (link ? `<p><a href="${escape(link)}">Open in Voke</a></p>` : "");
      const data = await call("emails", { from, to: [to], subject, html, ...(at ? { scheduled_at: at } : {}) });
      return data?.id ?? null;
    },
    async cancel(id) {
      await call(`emails/${encodeURIComponent(id)}/cancel`);
    },
  };
}
