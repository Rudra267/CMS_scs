import { getDatabasePool } from "@/lib/db";

type NavigationLink = { label: string; url: string };
type NavigationButton = { text: string; url: string };
const initialLinks: NavigationLink[] = [
  { label: "Home", url: "/" },
  { label: "About Us", url: "/about-us" },
  { label: "Academics", url: "/academics" },
  { label: "Facilities", url: "/facilities" },
  { label: "Admissions", url: "/admissions" },
  { label: "Gallery", url: "/gallery" },
  { label: "Contact Us", url: "/contact-us" },
];

function fail(error: unknown) {
  console.error("Website navigation database error", error);
  return Response.json({ error: "Unable to manage website navigation." }, { status: 500 });
}

async function ensureNavigationSettings() {
  const db = getDatabasePool();
  await db.query(`CREATE TABLE IF NOT EXISTS cms_managment.site_navigation (
    id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    links jsonb NOT NULL DEFAULT '[]'::jsonb,
    button_text varchar(120) NOT NULL DEFAULT 'Enquire Now',
    button_url text NOT NULL DEFAULT '#admission-enquiry',
    buttons jsonb NOT NULL DEFAULT '[]'::jsonb,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`);
  await db.query("ALTER TABLE cms_managment.site_navigation ADD COLUMN IF NOT EXISTS buttons jsonb NOT NULL DEFAULT '[]'::jsonb");
  await db.query(
    `INSERT INTO cms_managment.site_navigation (id,links,button_text,button_url,buttons)
     VALUES (1,$1::jsonb,'Enquire Now','#admission-enquiry','[{"text":"Enquire Now","url":"#admission-enquiry"}]'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [JSON.stringify(initialLinks)],
  );
}

export async function GET() {
  try {
    await ensureNavigationSettings();
    const result = await getDatabasePool().query(
      `SELECT links, CASE WHEN buttons='[]'::jsonb AND button_text<>'' THEN jsonb_build_array(jsonb_build_object('text',button_text,'url',button_url)) ELSE buttons END AS buttons,
       button_text AS "buttonText",button_url AS "buttonUrl"
       FROM cms_managment.site_navigation WHERE id=1`,
    );
    return Response.json(result.rows[0] ?? { links: initialLinks, buttons: [{ text: "Enquire Now", url: "#admission-enquiry" }] });
  } catch (error) {
    return fail(error);
  }
}

export async function PUT(request: Request) {
  try {
    await ensureNavigationSettings();
    const body = await request.json() as Record<string, unknown>;
    const links = Array.isArray(body.links) ? body.links as Record<string, unknown>[] : [];
    const validLinks = links.every((link) =>
      link && typeof link.label === "string" && link.label.trim() &&
      typeof link.url === "string" && link.url.trim(),
    );
    const buttons = Array.isArray(body.buttons) ? body.buttons as Record<string, unknown>[] : [];
    const validButtons = buttons.every((button) =>
      button && typeof button.text === "string" && button.text.trim() &&
      typeof button.url === "string" && button.url.trim(),
    );
    if (!validLinks || links.length > 30 || !validButtons || buttons.length > 10) {
      return Response.json({ error: "Enter a label and URL for each navigation link and button." }, { status: 400 });
    }
    const cleanLinks = links.map((link) => ({ label: (link.label as string).trim(), url: (link.url as string).trim() }));
    const cleanButtons = buttons.map((button) => ({ text: (button.text as string).trim(), url: (button.url as string).trim() }));
    const firstButton = cleanButtons[0] ?? { text: "", url: "" };
    const result = await getDatabasePool().query(
      `UPDATE cms_managment.site_navigation
       SET links=$1::jsonb,buttons=$2::jsonb,button_text=$3,button_url=$4,updated_at=now()
       WHERE id=1
       RETURNING links,buttons,button_text AS "buttonText",button_url AS "buttonUrl"`,
      [JSON.stringify(cleanLinks), JSON.stringify(cleanButtons), firstButton.text, firstButton.url],
    );
    return Response.json(result.rows[0]);
  } catch (error) {
    return fail(error);
  }
}
