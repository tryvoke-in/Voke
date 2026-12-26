import React, { useState } from "react";
import { X } from "lucide-react";

interface Props {
  id: string;
  value: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
  max: number;
  maxLength?: number;
  /** Also split on commas. Leave off where a value can contain one, e.g. "Austin, TX". */
  splitCommas?: boolean;
}

/** Text box that turns each entry into a removable chip. Enter or leaving the field adds, Backspace removes the last. */
export const ChipInput: React.FC<Props> = ({ id, value, onChange, placeholder, max, maxLength = 60, splitCommas }) => {
  const [text, setText] = useState("");

  const add = (raw: string) => {
    const next = [...value];
    for (const part of splitCommas ? raw.split(",") : [raw]) {
      const item = part.trim().slice(0, maxLength);
      if (item && next.length < max && !next.some((v) => v.toLowerCase() === item.toLowerCase())) next.push(item);
    }
    if (next.length !== value.length) onChange(next);
    setText("");
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Enter") { e.preventDefault(); add(text); }
    else if (e.key === "Backspace" && !text && value.length) onChange(value.slice(0, -1));
  };

  return (
    <div className="mt-1.5 flex min-h-11 w-full flex-wrap items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-2.5 py-1.5 focus-within:border-[#0F6B38] focus-within:ring-2 focus-within:ring-emerald-500/30">
      {value.map((item) => (
        <span key={item} className="inline-flex max-w-full items-center gap-1 rounded-lg bg-emerald-50 py-1 pl-2.5 pr-1 text-sm font-medium text-[#0F6B38]">
          <span className="truncate">{item}</span>
          <button type="button" aria-label={`Remove ${item}`} onClick={() => onChange(value.filter((v) => v !== item))}
            className="rounded p-0.5 hover:bg-emerald-100">
            <X className="h-3.5 w-3.5" />
          </button>
        </span>
      ))}
      <input id={id} value={text} disabled={value.length >= max}
        placeholder={value.length ? "" : placeholder}
        onChange={(e) => (splitCommas && e.target.value.includes(",") ? add(e.target.value) : setText(e.target.value))}
        onKeyDown={onKeyDown} onBlur={() => add(text)}
        className="h-7 min-w-[3rem] flex-1 bg-transparent px-1 text-[15px] placeholder:text-zinc-400 focus:outline-none" />
    </div>
  );
};
