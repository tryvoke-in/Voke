/**
 * /jobs/<title>-<id> (see vercel.json): the normal app page with the job's own title, preview and Google Jobs data
 * filled in on the server, because link previews and most crawlers don't run JavaScript.
 */
import { callJobs, jobPage, missingPage } from "./_lib/jobs.js";

async function loadTemplate(req) {
  // Only hosts attached to this Vercel project reach this function. Cookies let protected previews load their own page.
  const res = await fetch(`https://${req.headers.host}/index.html`, {
    headers: req.headers.cookie ? { cookie: req.headers.cookie } : {}, signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`template ${res.status}`);
  return res.text();
}

export default async function handler(req, res) {
  const id = String([req.query.slug].flat()[0] ?? "").split("-").pop();
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  try {
    const [template, result] = await Promise.all([loadTemplate(req), callJobs({ id }).catch((e) => ({ status: 503, error: e }))]);
    if (result.status === 200 && result.data?.job) {
      res.setHeader("Vercel-CDN-Cache-Control", "max-age=60");
      return res.status(200).send(jobPage(template, result.data.job));
    }
    // Only a real "not found" may tell Google to drop the page. Otherwise the visitor's browser fetches the job itself.
    const gone = result.status === 404;
    return res.status(gone ? 404 : 503).send(missingPage(template));
  } catch (e) {
    console.error("[job-page]", e.message);
    return res.status(503).send("<!doctype html><title>Voke</title><p>This page couldn't load. Please refresh.</p>");
  }
}
