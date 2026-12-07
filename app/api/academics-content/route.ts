import type { PoolClient } from "pg";
import { getDatabasePool } from "@/lib/db";

const sectionKeys = ["Academics Banner", "Primary Education", "High School Education"] as const;
const columns = `id, section_key AS "key", eyebrow, heading, highlight, description, body, image_name AS "imageName", image_url AS image, sort_order AS "sortOrder"`;
function branchId(request: Request) { const raw = new URL(request.url).searchParams.get("branchId"); if (!raw) return null; const id = Number(raw); return Number.isInteger(id) && id > 0 ? id : Number.NaN; }
const text = (value: unknown) => typeof value === "string" ? value.trim() : "";
async function hasOverride(db: PoolClient, id: number, key?: string) { const result = await db.query(`SELECT 1 FROM cms_managment.academics_sections WHERE branch_id=$1${key ? " AND section_key=$2" : ""} LIMIT 1`, key ? [id, key] : [id]); return Boolean(result.rows[0]); }
async function load(db: PoolClient, requested: number | null) {
  const result = await db.query(`SELECT DISTINCT ON (section_key) ${columns}, (branch_id IS NOT NULL) AS "hasBranchOverride" FROM cms_managment.academics_sections WHERE branch_id IS NOT DISTINCT FROM $1 OR ($1::integer IS NOT NULL AND branch_id IS NULL) ORDER BY section_key, (branch_id IS NULL), sort_order, id`, [requested]);
  result.rows.sort((a, b) => Number(a.sortOrder) - Number(b.sortOrder));
  return { sections: result.rows, scope: { branchId: requested, source: result.rows.some((row) => row.hasBranchOverride) ? "branch" : "corporate" } };
}
function fail(error: unknown) { console.error("Academics content database error", error); return Response.json({ error: "Unable to manage Academics content." }, { status: 500 }); }
export async function GET(request: Request) { const db = await getDatabasePool().connect(); try { const id = branchId(request); if (Number.isNaN(id)) return Response.json({ error: "Invalid branch id." }, { status: 400 }); return Response.json(await load(db, id)); } catch (error) { return fail(error); } finally { db.release(); } }
export async function POST(request: Request) {
  const db = await getDatabasePool().connect();
  try {
    const id = branchId(request); if (id === null || Number.isNaN(id)) return Response.json({ error: "Select a branch first." }, { status: 400 });
    const body = await request.json() as Record<string, unknown>; const key = text(body.key);
    if (body.action !== "createOverride" || !sectionKeys.includes(key as typeof sectionKeys[number])) return Response.json({ error: "Choose a valid Academics section." }, { status: 400 });
    await db.query("BEGIN");
    const branch = await db.query("SELECT 1 FROM public.schools WHERE id=$1 AND status=1", [id]);
    if (!branch.rows[0]) { await db.query("ROLLBACK"); return Response.json({ error: "Branch not found." }, { status: 404 }); }
    if (!await hasOverride(db, id, key)) await db.query(`INSERT INTO cms_managment.academics_sections (section_key, eyebrow, heading, highlight, description, body, image_name, image_url, sort_order, branch_id) SELECT section_key, eyebrow, heading, highlight, description, body, image_name, image_url, sort_order, $1 FROM cms_managment.academics_sections WHERE branch_id IS NULL AND section_key=$2`, [id, key]);
    await db.query("COMMIT"); return Response.json(await load(db, id), { status: 201 });
  } catch (error) { await db.query("ROLLBACK").catch(() => undefined); return fail(error); } finally { db.release(); }
}
export async function PUT(request: Request) {
  const db = await getDatabasePool().connect();
  try {
    const scope = branchId(request); if (Number.isNaN(scope)) return Response.json({ error: "Invalid branch id." }, { status: 400 });
    const body = await request.json() as Record<string, unknown>;
    const key = text(body.key), eyebrow = text(body.eyebrow), heading = text(body.heading), highlight = text(body.highlight), description = text(body.description), content = typeof body.body === "string" ? body.body : "", imageName = text(body.imageName), image = typeof body.image === "string" ? body.image : "", order = Number(body.sortOrder);
    if (!sectionKeys.includes(key as typeof sectionKeys[number]) || !heading || !Number.isInteger(order) || order < 1 || image.length > 8_000_000) return Response.json({ error: "Enter a heading and valid Academics content." }, { status: 400 });
    if (scope !== null && !await hasOverride(db, scope, key)) return Response.json({ error: "Customize this section before saving branch content." }, { status: 409 });
    const result = await db.query(`UPDATE cms_managment.academics_sections SET eyebrow=$1, heading=$2, highlight=$3, description=$4, body=$5, image_name=$6, image_url=$7, sort_order=$8, updated_at=now() WHERE section_key=$9 AND branch_id IS NOT DISTINCT FROM $10 RETURNING id`, [eyebrow, heading, highlight, description, content, imageName, image, order, key, scope]);
    if (!result.rows[0]) return Response.json({ error: "Academics section not found." }, { status: 404 });
    return Response.json(await load(db, scope));
  } catch (error) { return fail(error); } finally { db.release(); }
}
