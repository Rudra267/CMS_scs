import { DeleteObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { PoolClient } from "pg";
import { getDatabasePool } from "@/lib/db";

type SectionRow = { eyebrow: string; heading: string };
type CardRow = { id: number; title: string; description: string; order: number; color: string; imageName: string; imagePreview: string };
type CardInput = Omit<CardRow, "id">;
type ContentSource = "corporate" | "branch";

const cardColumns = `id, title, description, sort_order AS "order", color,
  image_name AS "imageName", background_image AS "imagePreview"`;

function textValue(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function branchIdFromRequest(request: Request) {
  const value = new URL(request.url).searchParams.get("branchId");
  if (value === null || value === "") return null;
  const branchId = Number(value);
  return Number.isInteger(branchId) && branchId > 0 ? branchId : Number.NaN;
}

function cardInput(body: Record<string, unknown>): CardInput | null {
  const title = textValue(body.title);
  const description = textValue(body.description);
  const order = Number(body.order);
  const color = textValue(body.color).toUpperCase();
  const imageName = textValue(body.imageName);
  const imagePreview = typeof body.imagePreview === "string" ? body.imagePreview : "";
  if (!title || !Number.isInteger(order) || order < 1 || !/^#[0-9A-F]{6}$/.test(color)) return null;
  if (imagePreview.length > 8_000_000) return null;
  return { title, description, order, color, imageName, imagePreview };
}

function serverError(error: unknown) {
  console.error("Why Choose Us database error", error);
  return Response.json({ error: "Unable to update Why Parents Choose Us." }, { status: 500 });
}

async function branchExists(client: PoolClient, branchId: number) {
  const result = await client.query(
    "SELECT 1 FROM public.schools WHERE id = $1 AND status = 1 LIMIT 1",
    [branchId],
  );
  return Boolean(result.rows[0]);
}

async function hasBranchOverride(client: PoolClient, branchId: number) {
  const result = await client.query(
    "SELECT 1 FROM cms_managment.why_choose_us_section WHERE branch_id = $1",
    [branchId],
  );
  return Boolean(result.rows[0]);
}

async function loadContent(client: PoolClient, requestedBranchId: number | null) {
  const useBranch = requestedBranchId !== null && await hasBranchOverride(client, requestedBranchId);
  const effectiveBranchId = useBranch ? requestedBranchId : null;
  const source: ContentSource = useBranch ? "branch" : "corporate";
  const [section, cards] = await Promise.all([
    client.query<SectionRow>(
      `SELECT eyebrow, heading FROM cms_managment.why_choose_us_section
       WHERE branch_id IS NOT DISTINCT FROM $1`,
      [effectiveBranchId],
    ),
    client.query<CardRow>(
      `SELECT ${cardColumns} FROM cms_managment.why_choose_us_cards
       WHERE branch_id IS NOT DISTINCT FROM $1
       ORDER BY sort_order, id`,
      [effectiveBranchId],
    ),
  ]);
  return {
    section: section.rows[0] ?? { eyebrow: "WHY PARENTS", heading: "CHOOSE US" },
    cards: cards.rows,
    scope: { branchId: requestedBranchId, source },
  };
}

async function requireWritableScope(client: PoolClient, branchId: number | null) {
  if (branchId === null) return true;
  return hasBranchOverride(client, branchId);
}

async function deleteCardImage(imageUrl: string) {
  if (!imageUrl) return;
  const region = process.env.AWS_REGION;
  const bucket = process.env.AWS_S3_BUCKET;
  if (!region || !bucket) throw new Error("Missing S3 configuration.");
  const parsedUrl = new URL(imageUrl);
  const expectedHosts = new Set([`${bucket}.s3.${region}.amazonaws.com`, `${bucket}.s3.amazonaws.com`]);
  const key = decodeURIComponent(parsedUrl.pathname.slice(1));
  if (!expectedHosts.has(parsedUrl.hostname) || !key.startsWith("cms/why-choose-us/")) return;
  await new S3Client({ region }).send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

export async function GET(request: Request) {
  const client = await getDatabasePool().connect();
  try {
    const branchId = branchIdFromRequest(request);
    if (Number.isNaN(branchId)) return Response.json({ error: "Invalid branch id." }, { status: 400 });
    return Response.json(await loadContent(client, branchId));
  } catch (error) {
    return serverError(error);
  } finally {
    client.release();
  }
}

export async function POST(request: Request) {
  const client = await getDatabasePool().connect();
  try {
    const branchId = branchIdFromRequest(request);
    if (Number.isNaN(branchId)) return Response.json({ error: "Invalid branch id." }, { status: 400 });
    const body = (await request.json()) as Record<string, unknown>;

    if (body.action === "createOverride") {
      if (branchId === null) return Response.json({ error: "Select a branch first." }, { status: 400 });
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock($1)", [branchId]);
      if (!await branchExists(client, branchId)) {
        await client.query("ROLLBACK");
        return Response.json({ error: "Branch not found." }, { status: 404 });
      }
      if (!await hasBranchOverride(client, branchId)) {
        await client.query(
          `INSERT INTO cms_managment.why_choose_us_section (id, eyebrow, heading, branch_id)
           SELECT (SELECT coalesce(max(id), 0) + 1 FROM cms_managment.why_choose_us_section), eyebrow, heading, $1
           FROM cms_managment.why_choose_us_section WHERE branch_id IS NULL`,
          [branchId],
        );
        await client.query(
          `INSERT INTO cms_managment.why_choose_us_cards
            (title, description, sort_order, color, image_name, background_image, branch_id, corporate_card_id)
           SELECT title, description, sort_order, color, image_name, background_image, $1, id
           FROM cms_managment.why_choose_us_cards WHERE branch_id IS NULL`,
          [branchId],
        );
      }
      await client.query("COMMIT");
      return Response.json(await loadContent(client, branchId), { status: 201 });
    }

    if (!await requireWritableScope(client, branchId)) {
      return Response.json({ error: "Create a branch override before editing this section." }, { status: 409 });
    }
    const card = cardInput(body);
    if (!card) return Response.json({ error: "Enter a title, valid order, and six-digit hex color." }, { status: 400 });
    const result = await client.query<CardRow>(
      `INSERT INTO cms_managment.why_choose_us_cards
        (title, description, sort_order, color, image_name, background_image, branch_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING ${cardColumns}`,
      [card.title, card.description, card.order, card.color, card.imageName, card.imagePreview, branchId],
    );
    return Response.json({ card: result.rows[0] }, { status: 201 });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    return serverError(error);
  } finally {
    client.release();
  }
}

export async function PATCH(request: Request) {
  const client = await getDatabasePool().connect();
  try {
    const branchId = branchIdFromRequest(request);
    if (Number.isNaN(branchId)) return Response.json({ error: "Invalid branch id." }, { status: 400 });
    if (!await requireWritableScope(client, branchId)) {
      return Response.json({ error: "Create a branch override before editing this section." }, { status: 409 });
    }
    const body = (await request.json()) as Record<string, unknown>;
    if (body.kind === "section") {
      const eyebrow = textValue(body.eyebrow);
      const heading = textValue(body.heading);
      if (!eyebrow || !heading) return Response.json({ error: "Both section headings are required." }, { status: 400 });
      const result = await client.query<SectionRow>(
        `UPDATE cms_managment.why_choose_us_section
         SET eyebrow = $1, heading = $2, updated_at = now()
         WHERE branch_id IS NOT DISTINCT FROM $3
         RETURNING eyebrow, heading`,
        [eyebrow, heading, branchId],
      );
      return Response.json({ section: result.rows[0] });
    }
    const id = Number(body.id);
    const card = cardInput(body);
    if (!Number.isInteger(id) || id < 1 || !card) return Response.json({ error: "Invalid feature card data." }, { status: 400 });
    const result = await client.query<CardRow>(
      `UPDATE cms_managment.why_choose_us_cards
       SET title = $1, description = $2, sort_order = $3, color = $4,
           image_name = $5, background_image = $6, updated_at = now()
       WHERE id = $7 AND branch_id IS NOT DISTINCT FROM $8
       RETURNING ${cardColumns}`,
      [card.title, card.description, card.order, card.color, card.imageName, card.imagePreview, id, branchId],
    );
    if (!result.rows[0]) return Response.json({ error: "Feature card not found." }, { status: 404 });
    return Response.json({ card: result.rows[0] });
  } catch (error) {
    return serverError(error);
  } finally {
    client.release();
  }
}

export async function DELETE(request: Request) {
  const client = await getDatabasePool().connect();
  try {
    const branchId = branchIdFromRequest(request);
    const id = Number(new URL(request.url).searchParams.get("id"));
    if (Number.isNaN(branchId) || !Number.isInteger(id) || id < 1) return Response.json({ error: "Invalid request." }, { status: 400 });
    if (!await requireWritableScope(client, branchId)) return Response.json({ error: "Create a branch override before editing this section." }, { status: 409 });
    await client.query("BEGIN");
    const result = await client.query<{ id: number; background_image: string }>(
      `DELETE FROM cms_managment.why_choose_us_cards
       WHERE id = $1 AND branch_id IS NOT DISTINCT FROM $2
       RETURNING id, background_image`,
      [id, branchId],
    );
    if (!result.rows[0]) {
      await client.query("ROLLBACK");
      return Response.json({ error: "Feature card not found." }, { status: 404 });
    }
    const imageUrl = result.rows[0].background_image;
    const references = imageUrl ? await client.query(
      "SELECT 1 FROM cms_managment.why_choose_us_cards WHERE background_image = $1 LIMIT 1",
      [imageUrl],
    ) : { rows: [] };
    if (!references.rows[0]) await deleteCardImage(imageUrl);
    await client.query("COMMIT");
    return Response.json({ deleted: true });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    return serverError(error);
  } finally {
    client.release();
  }
}
