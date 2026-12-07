import { queryDatabase } from "@/lib/db";

type BranchRow = {
  id: number;
  name: string;
  subdomain: string;
};

export async function GET() {
  try {
    const result = await queryDatabase<BranchRow>(`
      SELECT
        id,
        max(name) AS name,
        max(subdomain) AS subdomain
      FROM public.schools
      WHERE status = 1
        AND id <> 0
      GROUP BY id
      ORDER BY lower(max(name)), id
    `);

    return Response.json(
      { branches: result.rows },
      { headers: { "Cache-Control": "private, max-age=300" } },
    );
  } catch (error) {
    console.error("Branch list database error", error);
    return Response.json({ error: "Unable to load branches." }, { status: 500 });
  }
}
