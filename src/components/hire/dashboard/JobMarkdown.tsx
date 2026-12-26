import React from "react";
import ReactMarkdown, { type Components } from "react-markdown";

/** Local markdown styling: the Tailwind typography plugin is not enabled in this project. */
const MARKDOWN: Components = {
  h1: (p) => <h3 className="mb-2 mt-5 text-base font-semibold first:mt-0" {...p} />,
  h2: (p) => <h3 className="mb-2 mt-5 text-base font-semibold first:mt-0" {...p} />,
  h3: (p) => <h4 className="mb-1.5 mt-4 text-sm font-semibold first:mt-0" {...p} />,
  p: (p) => <p className="my-2 text-sm leading-relaxed text-zinc-700" {...p} />,
  ul: (p) => <ul className="my-2 list-disc space-y-1 pl-5 text-sm text-zinc-700" {...p} />,
  ol: (p) => <ol className="my-2 list-decimal space-y-1 pl-5 text-sm text-zinc-700" {...p} />,
  strong: (p) => <strong className="font-semibold text-zinc-900" {...p} />,
  a: (p) => <a className="font-medium text-[#0F6B38] underline underline-offset-2" target="_blank" rel="noopener noreferrer" {...p} />,
};

export const JobMarkdown: React.FC<{ children: string }> = ({ children }) => (
  <ReactMarkdown components={MARKDOWN}>{children}</ReactMarkdown>
);
