import { useRef, useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import EmailChips from "@/components/college/EmailChips";

const MAX = 500;
const EMAIL = /[^\s@,;:<>"'()[\]]+@[^\s@,;:<>"'()[\]]+\.[^\s@,;:<>"'()[\]]+/g;

/** Every email found anywhere in an Excel, CSV or text file, whatever the columns are called. */
async function emailsIn(file: File): Promise<string[]> {
  let text = "";
  if (/\.xlsx?$/i.test(file.name)) {
    const XLSX = await import("xlsx");
    const book = XLSX.read(await file.arrayBuffer());
    text = book.SheetNames.map((name) => XLSX.utils.sheet_to_csv(book.Sheets[name])).join("\n");
  } else {
    text = await file.text();
  }
  return Array.from(new Set((text.match(EMAIL) || []).map((e) => e.toLowerCase().replace(/\.+$/, ""))));
}

/** Lets in students who have no college email: typed, pasted or imported from a file. */
export default function StudentEmails({ value, onChange }: { value: string[]; onChange: (emails: string[]) => void }) {
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  // The list may change while a file is being read.
  const latest = useRef(value);
  latest.current = value;

  const load = async (file?: File) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return void toast.error("This file is too big. The limit is 5 MB.");
    setBusy(true);
    try {
      const found = await emailsIn(file);
      const now = latest.current;
      const fresh = found.filter((e) => !now.includes(e));
      const added = fresh.slice(0, Math.max(0, MAX - now.length));
      if (added.length) onChange([...now, ...added]);
      if (!found.length) toast.error("No emails found in this file.");
      else if (added.length < fresh.length) toast.warning(`${added.length} added. ${fresh.length - added.length} left out, as the limit is ${MAX}.`);
      else toast.success(`${added.length} added${found.length > fresh.length ? `, ${found.length - fresh.length} already in the list` : ""}.`);
    } catch (e) {
      console.warn("[student emails]", e);
      toast.error("Could not read this file. Use Excel, CSV or a text file.");
    }
    setBusy(false);
  };

  return (
    <div className="space-y-2 border-t border-border pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="hi-students" className="text-sm font-medium">Add students by email</label>
        <div className="flex gap-2">
          {value.length > 0 && <Button type="button" size="sm" variant="ghost" onClick={() => onChange([])}>Remove all</Button>}
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => picker.current?.click()}>
            <FileSpreadsheet className="mr-1.5 h-4 w-4" />{busy ? "Reading..." : "Import from file"}
          </Button>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        For students with no college email. Any email works, such as Gmail, and they can book as well as the group above. They must sign in to Voke with the same email.
      </p>
      <EmailChips id="hi-students" who="student" optional max={MAX} value={value} onChange={onChange} />
      <input ref={picker} type="file" className="hidden" aria-label="Student email file" accept=".xlsx,.xls,.csv,.txt"
        onChange={(e) => { load(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
  );
}
