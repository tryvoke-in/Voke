/** /jobs-feed.xml for job boards and /sitemap-jobs.xml for search engines (see vercel.json). */
import { callJobs, feedXml, sitemapXml } from "./_lib/jobs.js";

export default async function handler(req, res) {
  try {
    const { status, data } = await callJobs({ feed: true });
    // An error must never look like an empty feed: boards would take every job down.
    if (status !== 200 || !Array.isArray(data?.jobs)) throw new Error(`jobs ${status}`);
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Vercel-CDN-Cache-Control", "max-age=900");
    return res.status(200).send(req.query.kind === "sitemap" ? sitemapXml(data.jobs) : feedXml(data.jobs));
  } catch (e) {
    console.error("[jobs-xml]", e.message);
    return res.status(503).send("Temporarily unavailable");
  }
}
