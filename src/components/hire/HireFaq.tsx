import React from "react";
import { ArrowRight, Mail, CalendarDays } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { CONTAINER, SectionHeading, SectionPill } from "./shared";
import { HIRE_FAQS, SALES_EMAIL } from "./content";

export const HireFaq: React.FC = () => (
  <section id="faq" data-hire-theme="light" className="scroll-mt-10 bg-[#f8faf9] pb-28">
    <div className={`${CONTAINER} grid gap-12 lg:grid-cols-[0.85fr_1fr] lg:gap-20`}>
      <div className="self-start lg:sticky lg:top-28">
        <SectionPill>FAQ</SectionPill>
        <SectionHeading strong="What teams ask" soft="before they book." />
        <p className="mt-8 text-sm font-medium text-zinc-600">Still deciding?</p>
        <div className="mt-3 max-w-sm divide-y divide-zinc-200 overflow-hidden rounded-2xl border border-zinc-200 bg-white">
          {[
            { icon: CalendarDays, title: "Book a demo", detail: "Bring a role you're hiring for", href: "#book" },
            { icon: Mail, title: "Email us", detail: SALES_EMAIL, href: `mailto:${SALES_EMAIL}?subject=Hiring%20with%20Voke` },
          ].map(({ icon: Icon, title, detail, href }) => (
            <a key={title} href={href} className="group flex items-center gap-4 p-4 transition-colors hover:bg-emerald-50/60">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F6B38] text-white"><Icon className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-zinc-950">{title}</span>
                <span className="block truncate text-[13px] text-zinc-500">{detail}</span>
              </span>
              <ArrowRight className="h-4 w-4 text-zinc-400 transition-transform group-hover:translate-x-0.5" />
            </a>
          ))}
        </div>
      </div>

      <Accordion type="single" collapsible defaultValue="faq-1" className="w-full">
        {HIRE_FAQS.map(({ question, answer }, i) => (
          <AccordionItem key={question} value={`faq-${i}`} className="border-zinc-200">
            <AccordionTrigger className="gap-4 py-5 text-left text-[17px] font-semibold text-zinc-950 hover:no-underline">
              <span className="flex gap-4">
                <span className="pt-0.5 text-sm font-medium tabular-nums text-zinc-500">0{i + 1}</span>
                {question}
              </span>
            </AccordionTrigger>
            <AccordionContent className="pb-6 pl-9 pr-6 text-[15px] leading-relaxed text-zinc-600">{answer}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  </section>
);
