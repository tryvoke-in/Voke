/** Turns open company jobs into what search engines, link previews and job boards read. No I/O except callJobs(). */
export const SITE = "https://www.tryvoke.in";
const ENDPOINT = "https://qjytxvnszdfzvrlzcbzy.supabase.co/functions/v1/job-apply";
const PUBLISHABLE_KEY = "sb_publishable_DBD1Tnp7z3q_atLh5lquOA_pUfTVwpv"; // public: it ships in the website bundle

const TYPES = {
  full_time: { google: "FULL_TIME", label: "Full time" },
  part_time: { google: "PART_TIME", label: "Part time" },
  contract: { google: "CONTRACTOR", label: "Contract" },
  internship: { google: "INTERN", label: "Internship" },
};
const MODES = { on_site: "On-site", hybrid: "Hybrid", remote: "Remote" };

/** Resolves to { status, data }. Throws only when the request itself fails. */
export async function callJobs(body) {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { apikey: PUBLISHABLE_KEY, "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}

export const escapeHtml = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Control characters are not allowed in XML at all, even escaped.
const xmlText = (s) => String(s ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "");
const cdata = (s) => `<![CDATA[${xmlText(s).replaceAll("]]>", "]]]]><![CDATA[>")}]]>`;

export const jobPath = (job) => {
  // Must match publicJobUrl in src/services/hireJobsService.ts.
  const slug = job.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
  return `/jobs/${slug ? `${slug}-` : ""}${job.public_id}`;
};

const cities = (job) => (job.location ?? "").split(" / ").map((c) => c.trim()).filter(Boolean).map((c) => {
  const [city, ...region] = c.split(",").map((x) => x.trim());
  return { city, region: region.join(", ") };
});

export const countryName = (code) => {
  try { return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code; } catch { return code; }
};

const experience = ({ experience_min: min, experience_max: max }) => {
  if (min == null && max == null) return "";
  if (max == null) return `${min}+ years`;
  if (min == null) return `Up to ${max} years`;
  return min === max ? `${min} years` : `${min}–${max} years`;
};

export const summary = (job) =>
  [job.location, MODES[job.work_mode], TYPES[job.employment_type]?.label, experience(job)].filter(Boolean).join(" · ");

/** The small set of markdown the job form produces, as the <p>, <ul> and <li> that Google and the boards accept. */
export function markdownToHtml(md) {
  const out = [];
  let para = [], items = [];
  const inline = (s) => escapeHtml(s.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/(\*\*|__)(.+?)\1/g, "$2").replace(/(^|\s)[*_](\S.*?)[*_](?=\s|[.,;:!?]|$)/g, "$1$2"));
  const flush = () => {
    if (para.length) out.push(`<p>${para.map(inline).join("<br>")}</p>`);
    if (items.length) out.push(`<ul>${items.map((i) => `<li>${inline(i)}</li>`).join("")}</ul>`);
    para = []; items = [];
  };
  for (const raw of String(md ?? "").split("\n")) {
    const line = raw.trim();
    const item = line.match(/^(?:[-*+]|\d+[.)])\s+(.*)$/);
    const heading = line.match(/^#{1,6}\s+(.*)$/);
    if (!line) flush();
    else if (item) { if (para.length) flush(); items.push(item[1]); }
    else if (heading) { flush(); para.push(heading[1]); flush(); }
    else { if (items.length) flush(); para.push(line); }
  }
  flush();
  return out.join("");
}

/** The whole job as HTML: boards and Google want requirements in the description, not only the pitch. */
export function descriptionHtml(job) {
  const list = (title, values) => (values?.length ? `<p>${title}</p><ul>${values.map((v) => `<li>${escapeHtml(v)}</li>`).join("")}</ul>` : "");
  const facts = [
    MODES[job.work_mode] && `Work mode: ${MODES[job.work_mode]}`,
    job.work_mode === "remote" && `Open to applicants in: ${countryName(job.country)}`,
    experience(job) && `Experience: ${experience(job)}`,
  ].filter(Boolean);
  return markdownToHtml(job.description) + list("Must-haves", job.must_haves) + list("Skills", job.skills) + facts.map((f) => `<p>${escapeHtml(f)}</p>`).join("");
}

/** https://developers.google.com/search/docs/appearance/structured-data/job-posting */
export function jobPosting(job) {
  const remote = job.work_mode === "remote";
  const places = cities(job).map(({ city, region }) => ({
    "@type": "Place",
    address: { "@type": "PostalAddress", addressLocality: city, ...(region && { addressRegion: region }), addressCountry: job.country },
  }));
  return {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: job.designation || job.title,
    description: descriptionHtml(job),
    datePosted: job.published_at,
    employmentType: TYPES[job.employment_type]?.google ?? "OTHER",
    hiringOrganization: { "@type": "Organization", name: job.company_name },
    identifier: { "@type": "PropertyValue", name: job.company_name, value: job.public_id },
    // A remote job's cities are where the company is, not where the work happens.
    ...(remote
      ? { jobLocationType: "TELECOMMUTE", applicantLocationRequirements: { "@type": "Country", name: countryName(job.country) } }
      : places.length > 0 && { jobLocation: places.length === 1 ? places[0] : places }),
    ...(job.skills?.length && { skills: job.skills.join(", ") }),
    directApply: true,
    url: SITE + jobPath(job),
  };
}

/** Safe inside <script>: "</script>" in a job description must not end the tag. */
const scriptJson = (v) => JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

/** Homepage template minus the homepage's own content. */
const shell = (html) => html.replace(/<div id="root">[\s\S]*<\/body>/, () => '<div id="root"></div>\n  </body>');

const setTag = (html, pattern, tag) => (pattern.test(html) ? html.replace(pattern, () => tag) : html.replace("</head>", () => `${tag}\n</head>`));
const setMeta = (html, attr, key, content) =>
  setTag(html, new RegExp(`<meta ${attr}="${key}" content="[^"]*"\\s*/?>`), `<meta ${attr}="${key}" content="${escapeHtml(content)}" />`);

export function jobPage(template, job) {
  const title = `${job.title} at ${job.company_name}`;
  const description = `${job.company_name} is hiring: ${job.title}. ${summary(job)}. Apply online.`;
  const url = SITE + jobPath(job);
  let html = shell(template);
  html = setTag(html, /<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(title)}</title>`);
  html = setTag(html, /<link rel="canonical" href="[^"]*"\s*\/?>/, `<link rel="canonical" href="${escapeHtml(url)}" />`);
  html = html.replace(/<meta name="keywords" content="[^"]*"\s*\/?>/, "");
  for (const [attr, key, value] of [
    ["name", "description", description], ["name", "author", job.company_name], ["name", "robots", "index, follow"],
    ["property", "og:title", title], ["property", "og:description", description], ["property", "og:url", url],
    ["name", "twitter:title", title], ["name", "twitter:description", description],
  ]) html = setMeta(html, attr, key, value);
  html = html.replace(/<script id="voke-json-ld"[\s\S]*?<\/script>/, "");
  // job-data lets the page show the job straight away instead of asking for it again.
  return html.replace("</head>", () =>
    `<script id="job-posting-ld" type="application/ld+json">${scriptJson(jobPosting(job))}</script>\n` +
    `<script id="job-data" type="application/json">${scriptJson(job)}</script>\n</head>`);
}

/** For closed, draft and made-up links. */
export const missingPage = (template) => {
  let html = setTag(shell(template), /<title>[\s\S]*?<\/title>/, "<title>Job opening | Voke</title>");
  html = html.replace(/<script id="voke-json-ld"[\s\S]*?<\/script>/, "").replace(/<link rel="canonical" href="[^"]*"\s*\/?>/, "");
  return setMeta(html, "name", "robots", "noindex, nofollow");
};

/** One entry per city, in the tag names job boards share. */
export function feedXml(jobs) {
  const entries = jobs.flatMap((job) => {
    const places = cities(job);
    return (places.length ? places : [{ city: "", region: "" }]).map(({ city, region }, i) => {
      const fields = {
        title: job.title, date: new Date(job.published_at).toUTCString(), referencenumber: i ? `${job.public_id}-${i + 1}` : job.public_id,
        url: SITE + jobPath(job), company: job.company_name, city, state: region, country: job.country, description: descriptionHtml(job),
        jobtype: TYPES[job.employment_type]?.label, category: job.department, experience: experience(job), remotetype: MODES[job.work_mode],
      };
      return `  <job>\n${Object.entries(fields).filter(([, v]) => v).map(([k, v]) => `    <${k}>${cdata(v)}</${k}>`).join("\n")}\n  </job>`;
    });
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<source>\n  <publisher>Voke</publisher>\n  <publisherurl>${SITE}</publisherurl>\n  <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>\n${entries.join("\n")}\n</source>\n`;
}

export const sitemapXml = (jobs) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${jobs
    .map((j) => `  <url><loc>${escapeHtml(SITE + jobPath(j))}</loc><lastmod>${escapeHtml(j.updated_at)}</lastmod></url>`).join("\n")}\n</urlset>\n`;
