import type { PoolClient } from "pg";
import { getDatabasePool } from "@/lib/db";

const overrides = `
  SELECT branch_id, 'Why Parents Choose Us' AS section FROM cms_managment.why_choose_us_section WHERE branch_id IS NOT NULL
  UNION ALL SELECT branch_id, 'Global Standards' FROM cms_managment.global_standards_section WHERE branch_id IS NOT NULL
  UNION ALL SELECT branch_id, 'Facilities' FROM cms_managment.facilities_section WHERE branch_id IS NOT NULL
  UNION ALL SELECT branch_id, 'Admissions Call to Action' FROM cms_managment.admissions_cta_section WHERE branch_id IS NOT NULL
  UNION ALL SELECT branch_id, 'Admissions' FROM cms_managment.admissions_page_content WHERE branch_id IS NOT NULL
  UNION ALL SELECT branch_id, 'Gallery' FROM cms_managment.gallery_page_content WHERE branch_id IS NOT NULL
  UNION ALL SELECT branch_id, 'Contact Us' FROM cms_managment.contact_page_content WHERE branch_id IS NOT NULL
  UNION ALL SELECT branch_id, 'Schools Statistics' FROM cms_managment.statistics_section WHERE branch_id IS NOT NULL
  UNION ALL SELECT branch_id, 'Parent Stories & News Events' FROM cms_managment.stories_news_section WHERE branch_id IS NOT NULL
  UNION ALL SELECT branch_id, 'Homepage Banners' FROM cms_managment.homepage_banners WHERE branch_id IS NOT NULL
  UNION ALL SELECT branch_id, section_key FROM cms_managment.about_sections WHERE branch_id IS NOT NULL
  UNION ALL SELECT branch_id, section_key FROM cms_managment.academics_sections WHERE branch_id IS NOT NULL
`;
function failure(error: unknown) { console.error("Branch overrides database error", error); return Response.json({ error: "Unable to manage branch overrides." }, { status: 500 }); }
export async function GET() {
  try {
    const result = await getDatabasePool().query(`WITH overrides AS (${overrides}) SELECT schools.id, max(schools.name) AS name, overrides.section, CASE WHEN overrides.section IN ('Banner','Who We Are','Vision & Mission','Management','Our Journey','Diversity') THEN 'About Us page' WHEN overrides.section IN ('Academics Banner','Primary Education','High School Education') THEN 'Academics page' WHEN overrides.section = 'Facilities' THEN 'Facilities page' WHEN overrides.section = 'Admissions' THEN 'Admissions page' WHEN overrides.section = 'Gallery' THEN 'Gallery page' WHEN overrides.section = 'Contact Us' THEN 'Contact page' ELSE 'Home page' END AS page FROM overrides JOIN public.schools ON schools.id=overrides.branch_id WHERE schools.status=1 AND schools.id<>0 GROUP BY schools.id, overrides.section ORDER BY lower(max(schools.name)),schools.id, page, overrides.section`);
    const branches = new Map<number, { id: number; name: string; sections: string[]; pages: { name: string; sections: string[] }[] }>();
    for (const row of result.rows as { id: number; name: string; section: string; page: string }[]) {
      let branch = branches.get(row.id);
      if (!branch) { branch = { id: row.id, name: row.name, sections: [], pages: [] }; branches.set(row.id, branch); }
      if (!branch.sections.includes(row.section)) branch.sections.push(row.section);
      let page = branch.pages.find((item) => item.name === row.page);
      if (!page) { page = { name: row.page, sections: [] }; branch.pages.push(page); }
      page.sections.push(row.section);
    }
    return Response.json({ branches: [...branches.values()] });
  } catch (error) { return failure(error); }
}
export async function DELETE(request: Request) {
  const branchIdParam = new URL(request.url).searchParams.get("branchId");
  const client = await getDatabasePool().connect();
  try {
    if (branchIdParam === null) {
      await client.query("BEGIN");
      const branches = await client.query(`WITH overrides AS (${overrides}), all_override_branches AS (
        SELECT branch_id FROM overrides
        UNION ALL SELECT branch_id FROM cms_managment.why_choose_us_cards WHERE branch_id IS NOT NULL
        UNION ALL SELECT branch_id FROM cms_managment.global_standards_cards WHERE branch_id IS NOT NULL
        UNION ALL SELECT branch_id FROM cms_managment.facilities_cards WHERE branch_id IS NOT NULL
        UNION ALL SELECT branch_id FROM cms_managment.gallery_cards WHERE branch_id IS NOT NULL
        UNION ALL SELECT branch_id FROM cms_managment.contact_cards WHERE branch_id IS NOT NULL
        UNION ALL SELECT branch_id FROM cms_managment.parent_stories WHERE branch_id IS NOT NULL
        UNION ALL SELECT branch_id FROM cms_managment.news_events WHERE branch_id IS NOT NULL
        UNION ALL SELECT branch_id FROM cms_managment.statistics_cards WHERE branch_id IS NOT NULL
      ) SELECT DISTINCT branch_id FROM all_override_branches ORDER BY branch_id`);
      for (const row of branches.rows as { branch_id: number }[]) {
        await client.query("SELECT pg_advisory_xact_lock($1)", [200_000 + row.branch_id]);
      }
      for (const table of ["why_choose_us_cards", "global_standards_cards", "facilities_cards", "gallery_cards", "contact_cards", "parent_stories", "news_events", "statistics_cards", "homepage_banners"]) {
        await client.query(`DELETE FROM cms_managment.${table} WHERE branch_id IS NOT NULL`);
      }
      for (const table of ["why_choose_us_section", "global_standards_section", "facilities_section", "gallery_page_content", "contact_page_content", "admissions_cta_section", "admissions_page_content", "statistics_section", "stories_news_section", "about_sections", "academics_sections"]) {
        await client.query(`DELETE FROM cms_managment.${table} WHERE branch_id IS NOT NULL`);
      }
      await client.query("COMMIT");
      return Response.json({ reset: true, branches: branches.rowCount ?? branches.rows.length });
    }

    const branchId = Number(branchIdParam);
    if (!Number.isInteger(branchId) || branchId < 1) return Response.json({ error: "Select a valid branch." }, { status: 400 });
    const branch = await client.query("SELECT 1 FROM public.schools WHERE id=$1 AND status=1", [branchId]);
    if (!branch.rows[0]) return Response.json({ error: "Branch not found." }, { status: 404 });
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1)", [200_000 + branchId]);
    for (const table of ["why_choose_us_cards", "global_standards_cards", "facilities_cards", "gallery_cards", "contact_cards", "parent_stories", "news_events", "statistics_cards", "homepage_banners"]) {
      await client.query(`DELETE FROM cms_managment.${table} WHERE branch_id=$1`, [branchId]);
    }
    for (const table of ["why_choose_us_section", "global_standards_section", "facilities_section", "gallery_page_content", "contact_page_content", "admissions_cta_section", "admissions_page_content", "statistics_section", "stories_news_section", "about_sections", "academics_sections"]) {
      await client.query(`DELETE FROM cms_managment.${table} WHERE branch_id=$1`, [branchId]);
    }
    await client.query("COMMIT");
    return Response.json({ reset: true, branchId });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    return failure(error);
  } finally { client.release(); }
}
