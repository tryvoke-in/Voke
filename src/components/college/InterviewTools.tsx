import { useEffect, useRef, useState } from "react";
import Editor from "@monaco-editor/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ChatMessage, SharedCode } from "@/hooks/useInterviewCall";

const LANGUAGES = [
  ["python", "Python"], ["javascript", "JavaScript"], ["typescript", "TypeScript"], ["java", "Java"], ["cpp", "C++"],
  ["c", "C"], ["csharp", "C#"], ["go", "Go"], ["sql", "SQL"], ["html", "HTML"], ["plaintext", "Plain text"],
] as const;

/** Chat and a code page that everyone in the call sees and can write in. */
export default function InterviewTools({ messages, onChat, code, onCode }: {
  messages: ChatMessage[];
  onChat: (text: string) => void;
  code: SharedCode;
  onCode: (text: string, language: string) => void;
}) {
  const [open, setOpen] = useState<"chat" | "code" | null>(null);
  const [text, setText] = useState("");
  const [seen, setSeen] = useState(messages.length);
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open !== "chat") return;
    setSeen(messages.length);
    bottom.current?.scrollIntoView({ block: "nearest" });
  }, [open, messages.length]);
  const unread = messages.length - seen;

  return (
    <section className="space-y-3">
      <div className="flex gap-2">
        {(["chat", "code"] as const).map((id) => (
          <Button key={id} size="sm" variant={open === id ? "default" : "outline"} aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)}>
            {id === "chat" ? `Chat${unread > 0 ? ` (${unread} new)` : ""}` : "Code editor"}
          </Button>
        ))}
      </div>

      {open === "chat" && (
        <div className="space-y-2 rounded-xl border p-3 text-sm">
          <div className="max-h-56 space-y-1 overflow-y-auto" aria-live="polite">
            {!messages.length && <p className="text-muted-foreground">No messages yet.</p>}
            {messages.map((m) => <p key={m.id} className="whitespace-pre-wrap break-words"><b>{m.name}:</b> {m.text}</p>)}
            <div ref={bottom} />
          </div>
          <form className="flex gap-2" onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return;
            onChat(text.trim());
            setText("");
          }}>
            <Input aria-label="Message" placeholder="Type a message" maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
            <Button type="submit" size="sm" className="h-10">Send</Button>
          </form>
        </div>
      )}

      {open === "code" && (
        <div className="overflow-hidden rounded-xl border">
          <div className="flex flex-wrap items-center gap-2 border-b p-2 text-sm">
            <select aria-label="Language" className="h-8 rounded-md border bg-background px-2" value={code.language} onChange={(e) => onCode(code.text, e.target.value)}>
              {LANGUAGES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
            <span className="text-xs text-muted-foreground">Everyone sees this and can write in it. It is added to the report. It does not run the code.</span>
          </div>
          <Editor height="360px" theme="vs-dark" language={code.language} value={code.text}
            onChange={(value) => onCode(value ?? "", code.language)}
            options={{ minimap: { enabled: false }, fontSize: 14, automaticLayout: true, scrollBeyondLastLine: false }} />
        </div>
      )}
    </section>
  );
}
