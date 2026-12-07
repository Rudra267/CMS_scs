import { DeleteObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { PoolClient } from "pg";
import { getDatabasePool } from "@/lib/db";

type SectionRow = { eyebrow: string; heading: string; highlight: string; description: string; buttonText: string; buttonLink: string };
type CardRow = { id: number; title: string; heading: string; description: string; order: number; imageName: string; imagePreview: string; corporateCardId?: number | null };
type CardInput = Omit<CardRow, "id" | "corporateCardId">;

const cardColumns = `id, title, heading, description, sort_order AS "order",
  image_name AS "imageName", background_image AS "imagePreview",
  corporate_card_id AS "corporateCardId"`;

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
  const heading = textValue(body.heading);
  const description = textValue(body.description);
  const order = Number(body.order);
  const imageName = textValue(body.imageName);
  const imagePreview = typeof body.imagePreview === "string" ? body.imagePreview : "";
  if (!title || !heading || !Number.isInteger(order) || order < 1 || imagePreview.length > 8_000_000) return null;
  return { title, heading, description, order, imageName, imagePreview };
}

function serverError(error: unknown) {
  console.error("Facilities database error", error);
  return Response.json({ error: "Unable to update Facilities." }, { status: 500 });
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
    "SELECT 1 FROM cms_managment.facilities_section WHERE branch_id = $1",
    [branchId],
  );
  return Boolean(result.rows[0]);
}

async function loadContent(client: PoolClient, requestedBranchId: number | null) {
  const useBranch = requestedBranchId !== null && await hasBranchOverride(client, requestedBranchId);
  const effectiveBranchId = useBranch ? requestedBranchId : null;
  const [section, cards] = await Promise.all([
    client.query<SectionRow>(
      `SELECT eyebrow, heading, heading_highlight AS "highlight", description,
              button_text AS "buttonText", button_link AS "buttonLink"
       FROM cms_managment.facilities_section
       WHERE branch_id IS NOT DISTINCT FROM $1`,
      [effectiveBranchId],
    ),
    client.query<CardRow>(
      `SELECT ${cardColumns}
       FROM cms_managment.facilities_cards
       WHERE branch_id IS NOT DISTINCT FROM $1
       ORDER BY sort_order, id`,
      [effectiveBranchId],
    ),
  ]);
  return {
    section: section.rows[0] ?? {
      eyebrow: "WORLD CLASS FACILITIES",
      heading: "Spaces Built For",
      highlight: "Comfort And Growth",
      description: "Modern spaces that support learning, wellbeing, and student life.",
      buttonText: "Explore All Facilities",
      buttonLink: "#facilities",
    },
    cards: cards.rows,
    scope: { branchId: requestedBranchId, source: useBranch ? "branch" : "corporate" },
  };
}

async function writableScope(client: PoolClient, branchId: number | null) {
  return branchId === null || hasBranchOverride(client, branchId);
}

async function deleteFacilityImage(imageUrl: string) {
  if (!imageUrl) return;
  const region = process.env.AWS_REGION;
  const bucket = process.env.AWS_S3_BUCKET;
  if (!region || !bucket) throw new Error("Missing S3 configuration.");
  const parsedUrl = new URL(imageUrl);
  const expectedHosts = new Set([`${bucket}.s3.${region}.amazonaws.com`, `${bucket}.s3.amazonaws.com`]);
  const key = decodeURIComponent(parsedUrl.pathname.slice(1));
  if (!expectedHosts.has(parsedUrl.hostname) || !key.startsWith("cms/facilities/")) return;
  await new S3Client({ region }).send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

async function deleteImageWhenUnused(client: PoolClient, imageUrl: string) {
  if (!imageUrl) return;
  const references = await client.query(
    "SELECT 1 FROM cms_managment.facilities_cards WHERE background_image = $1 LIMIT 1",
    [imageUrl],
  );
  if (!references.rows[0]) await deleteFacilityImage(imageUrl);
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
      await client.query("SELECT pg_advisory_xact_lock($1)", [300_000 + branchId]);
      if (!await branchExists(client, branchId)) {
        await client.query("ROLLBACK");
        return Response.json({ error: "Branch not found." }, { status: 404 });
      }
      if (!await hasBranchOverride(client, branchId)) {
        await client.query(
          `INSERT INTO cms_managment.facilities_section
            (eyebrow, heading, heading_highlight, description, button_text, button_link, branch_id)
           SELECT eyebrow, heading, heading_highlight, description, button_text, button_link, $1
           FROM cms_managment.facilities_section WHERE branch_id IS NULL`,
          [branchId],
        );
        await client.query(
          `INSERT INTO cms_managment.facilities_cards
            (title, heading, description, sort_order, image_name, background_image, branch_id, corporate_card_id)
           SELECT title, heading, description, sort_order, image_name, background_image, $1, id
           FROM cms_managment.facilities_cards WHERE branch_id IS NULL`,
          [branchId],
        );
      }
      await client.query("COMMIT");
      return Response.json(await loadContent(client, branchId), { status: 201 });
    }

    if (!await writableScope(client, branchId)) {
      return Response.json({ error: "Create a branch override before editing this section." }, { status: 409 });
    }
    const card = cardInput(body);
    if (!card) return Response.json({ error: "Enter a facility title, heading, and valid order." }, { status: 400 });
    const result = await client.query<CardRow>(
      `INSERT INTO cms_managment.facilities_cards
        (title, heading, description, sort_order, image_name, background_image, branch_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING ${cardColumns}`,
      [card.title, card.heading, card.description, card.order, card.imageName, card.imagePreview, branchId],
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
    if (!await writableScope(client, branchId)) {
      return Response.json({ error: "Create a branch override before editing this section." }, { status: 409 });
    }
    const body = (await request.json()) as Record<string, unknown>;
    if (body.kind === "section") {
      const eyebrow = textValue(body.eyebrow);
      const heading = textValue(body.heading);
      const highlight = textValue(body.highlight);
      const description = textValue(body.description);
      const buttonText = textValue(body.buttonText);
      const buttonLink = textValue(body.buttonLink);
      if (!eyebrow || !heading || !highlight || !description || !buttonText || !buttonLink) {
        return Response.json({ error: "All section fields are required." }, { status: 400 });
      }
      const result = await client.query<SectionRow>(
        `UPDATE cms_managment.facilities_section
         SET eyebrow = $1, heading = $2, heading_highlight = $3, description = $4,
             button_text = $5, button_link = $6, updated_at = now()
         WHERE branch_id IS NOT DISTINCT FROM $7
         RETURNING eyebrow, heading, heading_highlight AS "highlight", description,
                   button_text AS "buttonText", button_link AS "buttonLink"`,
        [eyebrow, heading, highlight, description, buttonText, buttonLink, branchId],
      );
      return Response.json({ section: result.rows[0] });
    }

    const id = Number(body.id);
    const card = cardInput(body);
    if (!Number.isInteger(id) || id < 1 || !card) return Response.json({ error: "Invalid facility data." }, { status: 400 });
    await client.query("BEGIN");
    const previous = await client.query<{ background_image: string }>(
      `SELECT background_image FROM cms_managment.facilities_cards
       WHERE id = $1 AND branch_id IS NOT DISTINCT FROM $2 FOR UPDATE`,
      [id, branchId],
    );
    if (!previous.rows[0]) {
      await client.query("ROLLBACK");
      return Response.json({ error: "Facility not found." }, { status: 404 });
    }
    const result = await client.query<CardRow>(
      `UPDATE cms_managment.facilities_cards
       SET title = $1, heading = $2, description = $3, sort_order = $4,
           image_name = $5, background_image = $6, updated_at = now()
       WHERE id = $7 AND branch_id IS NOT DISTINCT FROM $8
       RETURNING ${cardColumns}`,
      [card.title, card.heading, card.description, card.order, card.imageName, card.imagePreview, id, branchId],
    );
    const oldImage = previous.rows[0].background_image;
    if (oldImage && oldImage !== card.imagePreview) await deleteImageWhenUnused(client, oldImage);
    await client.query("COMMIT");
    return Response.json({ card: result.rows[0] });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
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
    if (Number.isNaN(branchId) || !Number.isInteger(id) || id < 1) {
      return Response.json({ error: "Invalid request." }, { status: 400 });
    }
    if (!await writableScope(client, branchId)) {
      return Response.json({ error: "Create a branch override before editing this section." }, { status: 409 });
    }
    await client.query("BEGIN");
    const result = await client.query<{ background_image: string }>(
      `DELETE FROM cms_managment.facilities_cards
       WHERE id = $1 AND branch_id IS NOT DISTINCT FROM $2
       RETURNING background_image`,
      [id, branchId],
    );
    if (!result.rows[0]) {
      await client.query("ROLLBACK");
      return Response.json({ error: "Facility not found." }, { status: 404 });
    }
    await deleteImageWhenUnused(client, result.rows[0].background_image);
    await client.query("COMMIT");
    return Response.json({ deleted: true });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    return serverError(error);
  } finally {
    client.release();
  }
}
