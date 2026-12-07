import type { PoolClient } from "pg";
import { getDatabasePool } from "@/lib/db";

type Step = { description: string };

const columns = `subheading, heading, heading_highlight AS "headingHighlight", description,
  button_text AS "buttonText", button_link AS "buttonLink",
  secondary_button_text AS "secondaryButtonText", secondary_button_link AS "secondaryButtonLink",
  badge_title AS "badgeTitle", badge_year AS "badgeYear", badge_link AS "badgeLink",
  image_name AS "imageName", image_url AS "imagePreview",
  steps_eyebrow AS "stepsEyebrow", steps_heading AS "stepsHeading", steps`;
const dbColumns = `subheading, heading, heading_highlight, description,
  button_text, button_link, secondary_button_text, secondary_button_link,
  badge_title, badge_year, badge_link, image_name, image_url,
  steps_eyebrow, steps_heading, steps`;
const defaultSteps: Step[] = [
  { description: "Submit an enquiry for the preferred grade and campus." },
  { description: "Meet the counsellor to understand curriculum, facilities, and timings." },
  { description: "Complete student interaction or assessment where required." },
  { description: "Finish documentation and receive onboarding details." },
];
const defaults = {
  subheading: "ADMISSIONS 2024 - 2025",
  heading: "A simple path to join the next generation",
  headingHighlight: "join",
  description: "The admissions experience is clear, welcoming, and action-oriented, matching the homepage style with quick steps, important checkpoints, and parent-friendly guidance.",
  buttonText: "Enquire Now", buttonLink: "#admission-enquiry",
  secondaryButtonText: "Plan Visit", secondaryButtonLink: "#campus-visit",
  badgeTitle: "ADMISSIONS", badgeYear: "2024 - 2025", badgeLink: "#admissions",
  imageName: "", imagePreview: "", stepsEyebrow: "ADMISSION STEPS", stepsHeading: "Admission Steps", steps: defaultSteps,
};
const textFields = ["subheading", "heading", "headingHighlight", "description", "buttonText", "buttonLink", "secondaryButtonText", "secondaryButtonLink", "badgeTitle", "badgeYear", "badgeLink", "imageName", "imagePreview", "stepsEyebrow", "stepsHeading"] as const;
type Content = typeof defaults;

function getBranchId(request: Request) {
  const raw = new URL(request.url).searchParams.get("branchId");
  if (!raw) return null;
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : Number.NaN;
}
function cleanText(value: unknown) { return typeof value === "string" ? value.trim() : ""; }
function fail(error: unknown) { console.error("Admissions page database error", error); return Response.json({ error: "Unable to update Admissions page content." }, { status: 500 }); }
async function hasOverride(db: PoolClient, branchId: number) {
  const result = await db.query("SELECT 1 FROM cms_managment.admissions_page_content WHERE branch_id=$1 LIMIT 1", [branchId]);
  return Boolean(result.rows[0]);
}
async function load(db: PoolClient, branchId: number | null) {
  const branchOwns = branchId !== null && await hasOverride(db, branchId);
  const result = await db.query(`SELECT ${columns} FROM cms_managment.admissions_page_content WHERE branch_id IS NOT DISTINCT FROM $1`, [branchOwns ? branchId : null]);
  return { content: result.rows[0] ?? defaults, scope: { branchId, source: branchOwns ? "branch" : "corporate" } };
}
function parseSteps(value: unknown): Step[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > 20) return null;
  const steps = value.map((item) => ({ description: cleanText((item as Record<string, unknown>)?.description) }));
  return steps.every((step) => step.description.length > 0 && step.description.length <= 1000) ? steps : null;
}

export async function GET(request: Request) {
  const db = await getDatabasePool().connect();
  try {
    const branchId = getBranchId(request);
    if (Number.isNaN(branchId)) return Response.json({ error: "Invalid branch id." }, { status: 400 });
    return Response.json(await load(db, branchId));
  } catch (error) { return fail(error); }
  finally { db.release(); }
}

export async function POST(request: Request) {
  const db = await getDatabasePool().connect();
  try {
    const branchId = getBranchId(request);
    if (branchId === null || Number.isNaN(branchId)) return Response.json({ error: "Select a valid branch first." }, { status: 400 });
    const body = await request.json() as Record<string, unknown>;
    if (body.action !== "createOverride") return Response.json({ error: "Invalid override request." }, { status: 400 });
    await db.query("BEGIN");
    await db.query("SELECT pg_advisory_xact_lock($1)", [400_000 + branchId]);
    const exists = await db.query("SELECT 1 FROM public.schools WHERE id=$1 AND status=1", [branchId]);
    if (!exists.rows[0]) { await db.query("ROLLBACK"); return Response.json({ error: "Branch not found." }, { status: 404 }); }
    if (!await hasOverride(db, branchId)) {
      await db.query(`INSERT INTO cms_managment.admissions_page_content (id, ${dbColumns}, branch_id)
        SELECT (SELECT coalesce(max(id),0)+1 FROM cms_managment.admissions_page_content), ${dbColumns}, $1
        FROM cms_managment.admissions_page_content WHERE branch_id IS NULL`, [branchId]);
    }
    await db.query("COMMIT");
    return Response.json(await load(db, branchId), { status: 201 });
  } catch (error) { await db.query("ROLLBACK").catch(() => undefined); return fail(error); }
  finally { db.release(); }
}

export async function PUT(request: Request) {
  const db = await getDatabasePool().connect();
  try {
    const branchId = getBranchId(request);
    if (Number.isNaN(branchId)) return Response.json({ error: "Invalid branch id." }, { status: 400 });
    if (branchId !== null && !await hasOverride(db, branchId)) return Response.json({ error: "Customize this section for the branch before saving." }, { status: 409 });
    const body = await request.json() as Record<string, unknown>;
    const content = Object.fromEntries(textFields.map((field) => [field, cleanText(body[field])])) as Record<(typeof textFields)[number], string>;
    const steps = parseSteps(body.steps);
    const requiredFields = ["subheading", "heading", "headingHighlight", "description", "buttonText", "buttonLink", "secondaryButtonText", "secondaryButtonLink", "badgeTitle", "badgeYear", "badgeLink", "stepsEyebrow", "stepsHeading"] as const;
    if (requiredFields.some((field) => !content[field]) || !steps) return Response.json({ error: "Complete the required fields and add at least one admission step." }, { status: 400 });
    if (content.imagePreview.length > 8_000_000) return Response.json({ error: "Image URL is too long." }, { status: 400 });
    const fields = [...textFields];
    const sqlColumns = fields.map((field) => ({ headingHighlight: "heading_highlight", buttonText: "button_text", buttonLink: "button_link", secondaryButtonText: "secondary_button_text", secondaryButtonLink: "secondary_button_link", badgeTitle: "badge_title", badgeYear: "badge_year", badgeLink: "badge_link", imageName: "image_name", imagePreview: "image_url", stepsEyebrow: "steps_eyebrow", stepsHeading: "steps_heading" } as Record<string, string>)[field] ?? field);
    const assignments = sqlColumns.map((column, index) => `${column}=$${index + 1}`).join(", ");
    const result = await db.query(`UPDATE cms_managment.admissions_page_content SET ${assignments}, steps=$${fields.length + 1}::jsonb, updated_at=now() WHERE branch_id IS NOT DISTINCT FROM $${fields.length + 2} RETURNING ${columns}`,
      [...fields.map((field) => content[field]), JSON.stringify(steps), branchId]);
    if (!result.rows[0]) return Response.json({ error: "Admissions content was not found." }, { status: 404 });
    return Response.json({ content: result.rows[0], scope: { branchId, source: branchId === null ? "corporate" : "branch" } });
  } catch (error) { return fail(error); }
  finally { db.release(); }
}
