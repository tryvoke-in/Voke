import React from "react";

/** Shared 2-month plan: every ambassador has the same signup targets. */
const MONTHLY_TARGETS = [
  {
    month: "Month 1",
    theme: "Foundation & awareness",
    signups: 80,
    signupsLabel: "genuine signups",
    total: 80,
    deliverables: [
      "Introduce Voke on campus",
      "Share your referral link",
      "Publish at least 4 promotional stories/posts",
      "Conduct 1 demo or small awareness activity",
      "Collect initial feedback",
    ],
  },
  {
    month: "Month 2",
    theme: "Growth & activation",
    signups: 120,
    signupsLabel: "additional signups",
    total: 200,
    deliverables: [
      "Increase outreach",
      "Publish at least 4 more promotional stories/posts",
      "Conduct 1 additional demo/activity",
      "Follow up with registered users",
      "Collect feedback and report results",
    ],
  },
];

const WEEKLY_TARGETS = [
  {
    week: 1,
    signups: 20,
    total: 20,
    actions: [
      "Set up your ambassador profile and referral link",
      "Personally approach classmates",
      "Share a launch/intro message in relevant groups",
    ],
  },
  {
    week: 2,
    signups: 20,
    total: 40,
    actions: [
      "Share 2 promotional stories/posts",
      "Explain key Voke features",
      "Follow up with interested students",
    ],
  },
  {
    week: 3,
    signups: 25,
    total: 65,
    actions: [
      "Run a short classroom/peer demo",
      "Reach another student group or department",
      "Ask new users for first impressions",
    ],
  },
  {
    week: 4,
    signups: 15,
    total: 80,
    actions: [
      "Close the Month 1 target",
      "Submit signup summary, proof of promotion and top user feedback",
    ],
  },
  {
    week: 5,
    signups: 25,
    total: 105,
    actions: [
      "Restart outreach with feedback-led messaging",
      "Approach juniors/seniors and relevant student communities",
    ],
  },
  {
    week: 6,
    signups: 25,
    total: 130,
    actions: [
      "Share 2 promotional stories/posts",
      "Demonstrate mock interview and feedback features",
      "Follow up with signups",
    ],
  },
  {
    week: 7,
    signups: 35,
    total: 165,
    actions: [
      "Conduct your second campus activity/demo",
      "Request referrals from existing users",
      "Focus on genuine, interested students",
    ],
  },
  {
    week: 8,
    signups: 35,
    total: 200,
    actions: [
      "Reach the final target",
      "Verify your signup list",
      "Submit a final report with promotion links, activity summary and user feedback",
    ],
  },
];

const PANEL =
  "bg-[#FAF7F2] border border-[#E3DACB] rounded-xl shadow-[0_1px_2px_rgba(40,33,26,0.03)]";

const ActionList: React.FC<{ items: string[] }> = ({ items }) => (
  <ul className="list-disc pl-4 space-y-1 text-xs leading-relaxed text-[#3F362D] marker:text-[#8C8073]">
    {items.map((item) => (
      <li key={item}>{item}</li>
    ))}
  </ul>
);

export const AmbassadorTargetsSection: React.FC = () => (
  <div className="space-y-8">
    <p className="text-sm leading-relaxed text-[#3F362D] max-w-2xl">
      Your goal is <span className="font-semibold text-[#28211A]">200 genuine signups in 2 months</span>.
      The weekly split is a suggested pace, and you can go past any week&apos;s number.
    </p>

    <section aria-labelledby="monthly-targets" className="space-y-3">
      <h2 id="monthly-targets" className="text-base font-semibold text-[#28211A]">
        Monthly targets
      </h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {MONTHLY_TARGETS.map((m) => (
          <div key={m.month} className={`${PANEL} p-5 space-y-4`}>
            <div>
              <h3 className="text-sm font-semibold text-[#28211A]">{m.month}</h3>
              <p className="text-xs text-[#6E6358]">{m.theme}</p>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-xs text-[#3F362D]">
                <span className="text-2xl font-bold tabular-nums text-[#003B2D] mr-1.5">
                  {m.signups}
                </span>
                {m.signupsLabel}
              </p>
              <p className="text-xs tabular-nums text-[#6E6358]">{m.total} total</p>
            </div>
            <ActionList items={m.deliverables} />
          </div>
        ))}
      </div>
    </section>

    <section aria-labelledby="weekly-targets" className="space-y-3">
      <h2 id="weekly-targets" className="text-base font-semibold text-[#28211A]">
        Weekly targets
      </h2>
      <ol className={`${PANEL} divide-y divide-[#E6DEC8]`}>
        {WEEKLY_TARGETS.map((w) => (
          <li
            key={w.week}
            className="px-5 py-4 grid grid-cols-[1fr_auto] sm:grid-cols-[5rem_9rem_1fr] gap-x-4 gap-y-3"
          >
            <h3 className="text-sm font-semibold text-[#28211A]">Week {w.week}</h3>
            <div className="text-right sm:text-left">
              <p className="text-sm font-semibold tabular-nums text-[#003B2D]">
                {w.signups} new signups
              </p>
              <p className="text-xs tabular-nums text-[#6E6358]">{w.total} total</p>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <ActionList items={w.actions} />
            </div>
          </li>
        ))}
      </ol>
    </section>
  </div>
);
