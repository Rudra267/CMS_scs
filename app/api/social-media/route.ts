import { getDatabasePool } from "@/lib/db";

type SocialLink = { label: string; url: string; order: number };
const defaults: SocialLink[] = [
  { label: "FB", url: "https://facebook.com", order: 1 },
  { label: "IG", url: "https://instagram.com", order: 2 },
  { label: "TW", url: "https://x.com", order: 3 },
  { label: "IN", url: "https://linkedin.com", order: 4 },
];

function fail(error: unknown) {
  console.error("Social media CMS database error", error);
  return Response.json({ error: "Unable to manage social media links." }, { status: 500 });
}

async function ensureSocialLinks() {
  const db = getDatabasePool();
  const defaultJson = JSON.stringify(defaults).replaceAll("'", "''");
  await db.query(`CREATE TABLE IF NOT EXISTS cms_managment.site_navigation (
    id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    links jsonb NOT NULL DEFAULT '[]'::jsonb,
    button_text varchar(120) NOT NULL DEFAULT 'Enquire Now',
    button_url text NOT NULL DEFAULT '#admission-enquiry',
    buttons jsonb NOT NULL DEFAULT '[]'::jsonb,
    social_links jsonb NOT NULL DEFAULT '${defaultJson}'::jsonb,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`);
  await db.query(`ALTER TABLE cms_managment.site_navigation ADD COLUMN IF NOT EXISTS social_links jsonb NOT NULL DEFAULT '${defaultJson}'::jsonb`);
  await db.query(`INSERT INTO cms_managment.site_navigation(id,social_links) VALUES (1,'${defaultJson}'::jsonb) ON CONFLICT(id) DO NOTHING`);
}

export async function GET() {
  try {
    await ensureSocialLinks();
    const result = await getDatabasePool().query("SELECT social_links AS links FROM cms_managment.site_navigation WHERE id=1");
    return Response.json({ links: result.rows[0]?.links ?? defaults });
  } catch (error) {
    return fail(error);
  }
}

export async function PUT(request: Request) {
  try {
    await ensureSocialLinks();
    const body = await request.json() as Record<string, unknown>;
    const links = Array.isArray(body.links) ? body.links as Record<string, unknown>[] : [];
    const valid = links.length > 0 && links.length <= 12 && links.every((link) =>
      link && typeof link.label === "string" && link.label.trim().length > 0 && link.label.trim().length <= 8 &&
      typeof link.url === "string" && link.url.trim().length > 0 && Number.isInteger(Number(link.order)) && Number(link.order) > 0,
    );
    if (!valid) return Response.json({ error: "Keep at least one social link and enter a short label, URL, and positive order for each." }, { status: 400 });
    const cleanLinks = links.map((link) => ({ label: (link.label as string).trim().toUpperCase(), url: (link.url as string).trim(), order: Number(link.order) })).sort((a, b) => a.order - b.order);
    const result = await getDatabasePool().query(
      "UPDATE cms_managment.site_navigation SET social_links=$1::jsonb,updated_at=now() WHERE id=1 RETURNING social_links AS links",
      [JSON.stringify(cleanLinks)],
    );
    return Response.json({ links: result.rows[0]?.links ?? cleanLinks });
  } catch (error) {
    return fail(error);
  }
}
