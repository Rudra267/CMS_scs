import type { PoolClient } from "pg";
import { getDatabasePool } from "@/lib/db";

type SectionRow = { subheading: string; heading: string; description: string };
type CardRow = { id: number; title: string; description: string; order: number };

const cardColumns = `id, title, description, sort_order AS "order"`;

function textValue(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function branchIdFromRequest(request: Request) {
  const value = new URL(request.url).searchParams.get("branchId");
  if (value === null || value === "") return null;
  const branchId = Number(value);
  return Number.isInteger(branchId) && branchId > 0 ? branchId : Number.NaN;
}

function cardInput(body: Record<string, unknown>) {
  const title = textValue(body.title);
  const description = textValue(body.description);
  const order = Number(body.order);
  if (!title || !Number.isInteger(order) || order < 1) return null;
  return { title, description, order };
}

function serverError(error: unknown) {
  console.error("Global Standards database error", error);
  return Response.json({ error: "Unable to update Global Standards." }, { status: 500 });
}

async function branchExists(client: PoolClient, branchId: number) {
  const result = await client.query("SELECT 1 FROM public.schools WHERE id = $1 AND status = 1 LIMIT 1", [branchId]);
  return Boolean(result.rows[0]);
}

async function hasBranchOverride(client: PoolClient, branchId: number) {
  const result = await client.query("SELECT 1 FROM cms_managment.global_standards_section WHERE branch_id = $1", [branchId]);
  return Boolean(result.rows[0]);
}

async function loadContent(client: PoolClient, requestedBranchId: number | null) {
  const useBranch = requestedBranchId !== null && await hasBranchOverride(client, requestedBranchId);
  const effectiveBranchId = useBranch ? requestedBranchId : null;
  const [section, cards] = await Promise.all([
    client.query<SectionRow>(
      `SELECT subheading, heading, description
       FROM cms_managment.global_standards_section
       WHERE branch_id IS NOT DISTINCT FROM $1`,
      [effectiveBranchId],
    ),
    client.query<CardRow>(
      `SELECT ${cardColumns}
       FROM cms_managment.global_standards_cards
       WHERE branch_id IS NOT DISTINCT FROM $1
       ORDER BY sort_order, id`,
      [effectiveBranchId],
    ),
  ]);
  return {
    section: section.rows[0],
    cards: cards.rows,
    scope: { branchId: requestedBranchId, source: useBranch ? "branch" : "corporate" },
  };
}

async function writableScope(client: PoolClient, branchId: number | null) {
  return branchId === null || hasBranchOverride(client, branchId);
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
      await client.query("SELECT pg_advisory_xact_lock($1)", [100_000 + branchId]);
      if (!await branchExists(client, branchId)) {
        await client.query("ROLLBACK");
        return Response.json({ error: "Branch not found." }, { status: 404 });
      }
      if (!await hasBranchOverride(client, branchId)) {
        await client.query(
          `INSERT INTO cms_managment.global_standards_section
            (subheading, heading, description, branch_id)
           SELECT subheading, heading, description, $1
           FROM cms_managment.global_standards_section WHERE branch_id IS NULL`,
          [branchId],
        );
        await client.query(
          `INSERT INTO cms_managment.global_standards_cards
            (title, description, sort_order, branch_id, corporate_card_id)
           SELECT title, description, sort_order, $1, id
           FROM cms_managment.global_standards_cards WHERE branch_id IS NULL`,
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
    if (!card) return Response.json({ error: "Enter a card title and valid order." }, { status: 400 });
    const result = await client.query<CardRow>(
      `INSERT INTO cms_managment.global_standards_cards
        (title, description, sort_order, branch_id)
       VALUES ($1, $2, $3, $4)
       RETURNING ${cardColumns}`,
      [card.title, card.description, card.order, branchId],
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
      const subheading = textValue(body.subheading);
      const heading = textValue(body.heading);
      const description = textValue(body.description);
      if (!subheading || !heading || !description) return Response.json({ error: "All section text fields are required." }, { status: 400 });
      const result = await client.query<SectionRow>(
        `UPDATE cms_managment.global_standards_section
         SET subheading = $1, heading = $2, description = $3, updated_at = now()
         WHERE branch_id IS NOT DISTINCT FROM $4
         RETURNING subheading, heading, description`,
        [subheading, heading, description, branchId],
      );
      return Response.json({ section: result.rows[0] });
    }
    const id = Number(body.id);
    const card = cardInput(body);
    if (!Number.isInteger(id) || id < 1 || !card) return Response.json({ error: "Invalid content card data." }, { status: 400 });
    const result = await client.query<CardRow>(
      `UPDATE cms_managment.global_standards_cards
       SET title = $1, description = $2, sort_order = $3, updated_at = now()
       WHERE id = $4 AND branch_id IS NOT DISTINCT FROM $5
       RETURNING ${cardColumns}`,
      [card.title, card.description, card.order, id, branchId],
    );
    if (!result.rows[0]) return Response.json({ error: "Content card not found." }, { status: 404 });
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
    if (!await writableScope(client, branchId)) return Response.json({ error: "Create a branch override before editing this section." }, { status: 409 });
    const result = await client.query<{ id: number }>(
      `DELETE FROM cms_managment.global_standards_cards
       WHERE id = $1 AND branch_id IS NOT DISTINCT FROM $2
       RETURNING id`,
      [id, branchId],
    );
    if (!result.rows[0]) return Response.json({ error: "Content card not found." }, { status: 404 });
    return Response.json({ deleted: true });
  } catch (error) {
    return serverError(error);
  } finally {
    client.release();
  }
}
