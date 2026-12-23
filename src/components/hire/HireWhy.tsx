import React from "react";
import { motion } from "framer-motion";
import { CONTAINER, SectionHeading, SectionPill } from "./shared";

/** Isometric projection: grid units to SVG coordinates. */
const iso = (x: number, y: number, z = 0): string =>
  `${(150 + (x - y) * 0.866).toFixed(1)},${(62 + (x + y) * 0.5 - z).toFixed(1)}`;

const Box: React.FC<{ x: number; y: number; z?: number; w: number; d: number; h: number; accent?: boolean }> = ({
  x, y, z = 0, w, d, h, accent,
}) => {
  const top = z + h;
  const line = accent ? "#0F6B38" : "#a1a1aa";
  return (
    <g strokeLinejoin="round" stroke={line} strokeWidth={accent ? 1.4 : 1}>
      <polygon fill="#eef4f0" points={[iso(x, y + d, z), iso(x + w, y + d, z), iso(x + w, y + d, top), iso(x, y + d, top)].join(" ")} />
      <polygon fill="#e2ece6" points={[iso(x + w, y, z), iso(x + w, y + d, z), iso(x + w, y + d, top), iso(x + w, y, top)].join(" ")} />
      <polygon fill={accent ? "#d1f0de" : "#ffffff"} points={[iso(x, y, top), iso(x + w, y, top), iso(x + w, y + d, top), iso(x, y + d, top)].join(" ")} />
    </g>
  );
};

const Art: React.FC<{ tag: string; children: React.ReactNode }> = ({ tag, children }) => (
  <svg viewBox="0 0 300 220" className="h-auto w-full" aria-hidden="true">
    <Box x={0} y={0} w={130} d={130} h={4} />
    {children}
    <g>
      <rect x="214" y="22" width={tag.length * 5.6 + 18} height="21" rx="6" fill="#0F6B38" />
      <text x="222" y="36.5" fill="#fff" fontSize="11" fontWeight="700" fontFamily="Inter, sans-serif">{tag}</text>
    </g>
  </svg>
);

const REASONS = [
  {
    title: "Everyone gets a first round",
    body: "Resumes hide good people. Voke interviews every applicant,",
    strong: "so nobody is cut for a badly written CV.",
    art: (
      <Art tag="Voke">
        {[0, 1, 2].flatMap((row) => [0, 1, 2].map((col) => (
          <Box key={`${row}${col}`} x={14 + col * 38} y={14 + row * 38} z={4} w={26} d={26} h={row === 1 && col === 1 ? 34 : 12} accent={row === 1 && col === 1} />
        )))}
      </Art>
    ),
  },
  {
    title: "Your engineers keep their week",
    body: "No scheduling, no repeat screening calls. Candidates interview when it suits them,",
    strong: "and your team only meets the shortlist.",
    art: (
      <Art tag="Voke">
        {[0, 1, 2, 3].map((level) => (
          <Box key={level} x={34} y={34} z={4 + level * 17} w={62} d={62} h={14} accent={level === 3} />
        ))}
      </Art>
    ),
  },
  {
    title: "Evidence, not a gut feeling",
    body: "Every score comes with the recording, the transcript and a reason for each answer.",
    strong: "You make the decision.",
    art: (
      <Art tag="Your call">
        {[18, 32, 46, 62].map((height, i) => (
          <Box key={height} x={14 + i * 27} y={46} z={4} w={19} d={38} h={height} accent={i === 3} />
        ))}
      </Art>
    ),
  },
];

export const HireWhy: React.FC = () => (
  <section id="why" data-hire-theme="light" className="scroll-mt-16 bg-[#f8faf9] pb-20 pt-10 sm:pb-28">
    <div className={CONTAINER}>
      <SectionPill>Why Voke</SectionPill>
      <SectionHeading strong="Meet fewer people." soft="Hire better ones." />
    </div>
    <div className="mt-12 border-y border-zinc-200">
      <div className="mx-auto grid max-w-[1120px] md:grid-cols-3">
        {REASONS.map((reason, i) => (
          <motion.article
            key={reason.title}
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ delay: i * 0.1, duration: 0.45 }}
            className="border-zinc-200 p-6 max-md:border-b max-md:last:border-b-0 sm:p-8 md:border-l md:last:border-r"
          >
            <div className="mx-auto max-w-[320px]">{reason.art}</div>
            <h3 className="mt-6 font-serif text-[1.75rem] leading-tight text-zinc-950">{reason.title}</h3>
            <p className="mt-3 text-[15px] leading-relaxed text-zinc-600">
              {reason.body} <strong className="font-semibold text-zinc-900">{reason.strong}</strong>
            </p>
          </motion.article>
        ))}
      </div>
    </div>
  </section>
);
