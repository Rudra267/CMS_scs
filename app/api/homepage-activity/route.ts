import { getDatabasePool } from "@/lib/db";

const sources = [
  "homepage_banners",
  "why_choose_us_section",
  "why_choose_us_cards",
  "global_standards_section",
  "global_standards_cards",
  "facilities_section",
  "facilities_cards",
  "statistics_section",
  "statistics_cards",
  "stories_news_section",
  "parent_stories",
  "news_events",
  "admissions_cta_section",
  "about_sections",
  "academics_sections",
];

export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("branchId");
  const branchId = raw ? Number(raw) : null;
  if (raw && (!Number.isInteger(branchId) || Number(branchId) < 1)) {
    return Response.json({ error: "Invalid branch id." }, { status: 400 });
  }

  try {
    const union = sources.map((table) => `
      SELECT CASE WHEN $1::integer IS NOT NULL THEN COALESCE(
        (SELECT max(updated_at) FROM cms_managment.${table} WHERE branch_id = $1),
        (SELECT max(updated_at) FROM cms_managment.${table} WHERE branch_id IS NULL)
      ) ELSE (SELECT max(updated_at) FROM cms_managment.${table} WHERE branch_id IS NULL) END AS updated_at
    `).join(" UNION ALL ");
    const result = await getDatabasePool().query(`SELECT max(updated_at) AS "lastUpdated" FROM (${union}) activity`, [branchId]);
    return Response.json({ lastUpdated: result.rows[0]?.lastUpdated ?? null });
  } catch (error) {
    console.error("Homepage activity lookup failed", error);
    return Response.json({ error: "Unable to load homepage activity." }, { status: 500 });
  }
}
