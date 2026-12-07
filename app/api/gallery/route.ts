import type { PoolClient } from "pg";
import { getDatabasePool } from "@/lib/db";

type GalleryBanner = {
  subheading: string; heading: string; headingHighlight: string; description: string;
  buttonText: string; buttonLink: string; secondaryButtonText: string; secondaryButtonLink: string;
  imageName: string; imagePreview: string;
};
type GalleryCard = { id: number; title: string; category: string; imageName: string; imagePreview: string; order: number; corporateCardId?: number | null };
const bannerColumns = `subheading, heading, heading_highlight AS "headingHighlight", description,
  button_text AS "buttonText", button_link AS "buttonLink",
  secondary_button_text AS "secondaryButtonText", secondary_button_link AS "secondaryButtonLink",
  image_name AS "imageName", image_url AS "imagePreview"`;
const bannerDbColumns = `subheading, heading, heading_highlight, description, button_text, button_link,
  secondary_button_text, secondary_button_link, image_name, image_url`;
const cardColumns = `id, title, category, image_name AS "imageName", image_url AS "imagePreview",
  sort_order AS "order", corporate_card_id AS "corporateCardId"`;
const defaults: GalleryBanner = {
  subheading: "CAMPUS GALLERY", heading: "Moments from a vibrant school life", headingHighlight: "vibrant",
  description: "Take a look at the people, places, and moments that make our campus special.",
  buttonText: "Explore Gallery", buttonLink: "#gallery", secondaryButtonText: "Plan a Visit", secondaryButtonLink: "#campus-visit",
  imageName: "", imagePreview: "",
};
const textFields = ["subheading", "heading", "headingHighlight", "description", "buttonText", "buttonLink", "secondaryButtonText", "secondaryButtonLink", "imageName", "imagePreview"] as const;

function branchId(request: Request) {
  const raw = new URL(request.url).searchParams.get("branchId");
  if (!raw) return null;
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : Number.NaN;
}
function text(value: unknown) { return typeof value === "string" ? value.trim() : ""; }
function fail(error: unknown) { console.error("Gallery CMS database error", error); return Response.json({ error: "Unable to update Gallery content." }, { status: 500 }); }
async function hasOverride(db: PoolClient, id: number) {
  const result = await db.query("SELECT 1 FROM cms_managment.gallery_page_content WHERE branch_id=$1 LIMIT 1", [id]);
  return Boolean(result.rows[0]);
}
async function canWrite(db: PoolClient, id: number | null) { return id === null || hasOverride(db, id); }
async function load(db: PoolClient, id: number | null) {
  const own = id !== null && await hasOverride(db, id);
  const scope = own ? id : null;
  const [banner, cards] = await Promise.all([
    db.query<GalleryBanner>(`SELECT ${bannerColumns} FROM cms_managment.gallery_page_content WHERE branch_id IS NOT DISTINCT FROM $1`, [scope]),
    db.query<GalleryCard>(`SELECT ${cardColumns} FROM cms_managment.gallery_cards WHERE branch_id IS NOT DISTINCT FROM $1 ORDER BY sort_order,id`, [scope]),
  ]);
  return { banner: banner.rows[0] ?? defaults, cards: cards.rows, scope: { branchId: id, source: own ? "branch" : "corporate" } };
}
function cardInput(body: Record<string, unknown>) {
  const title = text(body.title), category = text(body.category), imageName = text(body.imageName);
  const imagePreview = typeof body.imagePreview === "string" ? body.imagePreview : "";
  const order = Number(body.order);
  if (!title || !category || !Number.isInteger(order) || order < 1 || imagePreview.length > 8_000_000) return null;
  return { title, category, imageName, imagePreview, order };
}

export async function GET(request: Request) {
  const db = await getDatabasePool().connect();
  try { const id = branchId(request); if (Number.isNaN(id)) return Response.json({ error: "Invalid branch id." }, { status: 400 }); return Response.json(await load(db, id)); }
  catch (error) { return fail(error); } finally { db.release(); }
}

export async function POST(request: Request) {
  const db = await getDatabasePool().connect();
  try {
    const id = branchId(request); if (Number.isNaN(id)) return Response.json({ error: "Invalid branch id." }, { status: 400 });
    const body = await request.json() as Record<string, unknown>;
    if (body.action === "createOverride") {
      if (id === null) return Response.json({ error: "Select a branch first." }, { status: 400 });
      await db.query("BEGIN"); await db.query("SELECT pg_advisory_xact_lock($1)", [500_000 + id]);
      const exists = await db.query("SELECT 1 FROM public.schools WHERE id=$1 AND status=1", [id]);
      if (!exists.rows[0]) { await db.query("ROLLBACK"); return Response.json({ error: "Branch not found." }, { status: 404 }); }
      if (!await hasOverride(db, id)) {
        await db.query(`INSERT INTO cms_managment.gallery_page_content (id, ${bannerDbColumns}, branch_id)
          SELECT (SELECT coalesce(max(id),0)+1 FROM cms_managment.gallery_page_content), ${bannerDbColumns}, $1
          FROM cms_managment.gallery_page_content WHERE branch_id IS NULL`, [id]);
        await db.query(`INSERT INTO cms_managment.gallery_cards (title,category,image_name,image_url,sort_order,branch_id,corporate_card_id)
          SELECT title,category,image_name,image_url,sort_order,$1,id FROM cms_managment.gallery_cards WHERE branch_id IS NULL`, [id]);
      }
      await db.query("COMMIT"); return Response.json(await load(db, id), { status: 201 });
    }
    if (!await canWrite(db, id)) return Response.json({ error: "Customize Gallery content for this branch before adding cards." }, { status: 409 });
    const card = cardInput(body); if (!card) return Response.json({ error: "Enter a title, category, image, and valid order." }, { status: 400 });
    const result = await db.query<GalleryCard>(`INSERT INTO cms_managment.gallery_cards (title,category,image_name,image_url,sort_order,branch_id)
      VALUES ($1,$2,$3,$4,$5,$6) RETURNING ${cardColumns}`,
    [card.title,card.category,card.imageName,card.imagePreview,card.order,id]);
    return Response.json({ card: result.rows[0] }, { status: 201 });
  } catch (error) { await db.query("ROLLBACK").catch(() => undefined); return fail(error); } finally { db.release(); }
}

export async function PUT(request: Request) {
  const db = await getDatabasePool().connect();
  try {
    const id = branchId(request); if (Number.isNaN(id)) return Response.json({ error: "Invalid branch id." }, { status: 400 });
    if (!await canWrite(db, id)) return Response.json({ error: "Customize Gallery content for this branch before saving." }, { status: 409 });
    const body = await request.json() as Record<string, unknown>;
    const banner = Object.fromEntries(textFields.map((field) => [field, field === "imagePreview" && typeof body[field] === "string" ? body[field] : text(body[field])])) as Record<(typeof textFields)[number], string>;
    if (["subheading","heading","headingHighlight","description"].some((field) => !banner[field as keyof typeof banner])) return Response.json({ error: "Complete the banner text fields." }, { status: 400 });
    if (banner.imagePreview.length > 8_000_000) return Response.json({ error: "Image URL is too long." }, { status: 400 });
    const values: unknown[] = textFields.map((field) => banner[field]);
    values.push(id);
    const result = await db.query<GalleryBanner>(`UPDATE cms_managment.gallery_page_content SET
      subheading=$1,heading=$2,heading_highlight=$3,description=$4,button_text=$5,button_link=$6,
      secondary_button_text=$7,secondary_button_link=$8,image_name=$9,image_url=$10,updated_at=now()
      WHERE branch_id IS NOT DISTINCT FROM $11 RETURNING ${bannerColumns}`,
    values);
    if (!result.rows[0]) return Response.json({ error: "Gallery banner was not found." }, { status: 404 });
    return Response.json({ banner: result.rows[0], scope: { branchId: id, source: id === null ? "corporate" : "branch" } });
  } catch (error) { return fail(error); } finally { db.release(); }
}

export async function PATCH(request: Request) {
  const db = await getDatabasePool().connect();
  try {
    const id = branchId(request); if (Number.isNaN(id)) return Response.json({ error: "Invalid branch id." }, { status: 400 });
    if (!await canWrite(db, id)) return Response.json({ error: "Customize Gallery content for this branch before editing cards." }, { status: 409 });
    const body = await request.json() as Record<string, unknown>; const card = cardInput(body); const cardId = Number(body.id);
    if (!Number.isInteger(cardId) || cardId < 1 || !card) return Response.json({ error: "Invalid gallery card." }, { status: 400 });
    const result = await db.query<GalleryCard>(`UPDATE cms_managment.gallery_cards SET title=$1,category=$2,image_name=$3,image_url=$4,sort_order=$5,updated_at=now()
      WHERE id=$6 AND branch_id IS NOT DISTINCT FROM $7 RETURNING ${cardColumns}`,
    [card.title,card.category,card.imageName,card.imagePreview,card.order,cardId,id]);
    if (!result.rows[0]) return Response.json({ error: "Gallery card was not found." }, { status: 404 });
    return Response.json({ card: result.rows[0] });
  } catch (error) { return fail(error); } finally { db.release(); }
}

export async function DELETE(request: Request) {
  const db = await getDatabasePool().connect();
  try {
    const url = new URL(request.url), id = branchId(request), cardId = Number(url.searchParams.get("id"));
    if (Number.isNaN(id) || !Number.isInteger(cardId) || cardId < 1) return Response.json({ error: "Invalid request." }, { status: 400 });
    if (!await canWrite(db, id)) return Response.json({ error: "Customize Gallery content for this branch before deleting cards." }, { status: 409 });
    const result = await db.query("DELETE FROM cms_managment.gallery_cards WHERE id=$1 AND branch_id IS NOT DISTINCT FROM $2 RETURNING id", [cardId,id]);
    if (!result.rows[0]) return Response.json({ error: "Gallery card was not found." }, { status: 404 });
    return Response.json({ deleted: true });
  } catch (error) { return fail(error); } finally { db.release(); }
}
