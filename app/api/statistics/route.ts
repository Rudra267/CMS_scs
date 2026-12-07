import type { PoolClient } from "pg";
import { getDatabasePool } from "@/lib/db";

type Statistic = { id: number; icon: string; value: string; suffix: string; label: string; color: string; order: number };
const defaults = { subheading: "ACHIEVEMENTS", heading: "A Legacy of Excellence", description: "Decades of commitment to shaping brilliant minds and achieving extraordinary outcomes globally." };
const cardColumns = 'id, icon, value, suffix, label, color, sort_order AS "order"';
const text = (value: unknown) => typeof value === "string" ? value.trim() : "";
function branchId(request: Request) { const value = new URL(request.url).searchParams.get("branchId"); if (!value) return null; const id = Number(value); return Number.isInteger(id) && id > 0 ? id : Number.NaN; }
async function hasOverride(client: PoolClient, id: number) { const r = await client.query("SELECT 1 FROM cms_managment.statistics_section WHERE branch_id=$1", [id]); return Boolean(r.rows[0]); }
async function load(client: PoolClient, requested: number | null) {
  const useBranch = requested !== null && await hasOverride(client, requested); const effective = useBranch ? requested : null;
  const [section, cards] = await Promise.all([
    client.query("SELECT subheading, heading, description FROM cms_managment.statistics_section WHERE branch_id IS NOT DISTINCT FROM $1", [effective]),
    client.query(`SELECT ${cardColumns} FROM cms_managment.statistics_cards WHERE branch_id IS NOT DISTINCT FROM $1 ORDER BY sort_order,id`, [effective]),
  ]);
  return { section: section.rows[0] ?? defaults, statistics: cards.rows, scope: { branchId: requested, source: useBranch ? "branch" : "corporate" } };
}
function fail(error: unknown) { console.error("Statistics database error", error); return Response.json({ error: "Unable to update Schools Statistics." }, { status: 500 }); }
function input(body: Record<string, unknown>) {
  const icon=text(body.icon), value=text(body.value), suffix=text(body.suffix), label=text(body.label), color=text(body.color), order=Number(body.order);
  if (!["trophy","people","cap"].includes(icon) || !value || !label || !/^#[0-9A-Fa-f]{6}$/.test(color) || !Number.isInteger(order) || order<1) return null;
  return { icon,value,suffix,label,color,order };
}
export async function GET(request: Request) { const db=await getDatabasePool().connect(); try { const id=branchId(request); if(Number.isNaN(id)) return Response.json({error:"Invalid branch id."},{status:400}); return Response.json(await load(db,id)); } catch(e) { return fail(e); } finally { db.release(); } }
export async function POST(request: Request) {
  const db=await getDatabasePool().connect();
  try {
    const id=branchId(request); if(Number.isNaN(id)) return Response.json({error:"Invalid branch id."},{status:400});
    const body=await request.json() as Record<string,unknown>;
    if(body.action!=="createOverride" || id===null) return Response.json({error:"Invalid override request."},{status:400});
    await db.query("BEGIN");
    const branch=await db.query("SELECT 1 FROM public.schools WHERE id=$1 AND status=1",[id]);
    if(!branch.rows[0]) { await db.query("ROLLBACK"); return Response.json({error:"Branch not found."},{status:404}); }
    if(!await hasOverride(db,id)) {
      await db.query("INSERT INTO cms_managment.statistics_section (id,subheading,heading,description,branch_id) SELECT (SELECT coalesce(max(id),0)+1 FROM cms_managment.statistics_section),subheading,heading,description,$1 FROM cms_managment.statistics_section WHERE branch_id IS NULL",[id]);
      await db.query("INSERT INTO cms_managment.statistics_cards (icon,value,suffix,label,color,sort_order,branch_id,corporate_card_id) SELECT icon,value,suffix,label,color,sort_order,$1,id FROM cms_managment.statistics_cards WHERE branch_id IS NULL",[id]);
    }
    await db.query("COMMIT"); return Response.json(await load(db,id),{status:201});
  } catch(e) { await db.query("ROLLBACK").catch(()=>undefined); return fail(e); } finally { db.release(); }
}
export async function PATCH(request: Request) {
  const db=await getDatabasePool().connect(); try {
    const id=branchId(request); if(Number.isNaN(id)) return Response.json({error:"Invalid branch id."},{status:400});
    if(id!==null && !await hasOverride(db,id)) return Response.json({error:"Create a branch override before editing these statistics."},{status:409});
    const body=await request.json() as Record<string,unknown>;
    if(body.kind==="section") {
      const subheading=text(body.subheading), heading=text(body.heading), description=text(body.description);
      if(!subheading||!heading||!description) return Response.json({error:"Complete all section text fields."},{status:400});
      await db.query("UPDATE cms_managment.statistics_section SET subheading=$1,heading=$2,description=$3,updated_at=now() WHERE branch_id IS NOT DISTINCT FROM $4",[subheading,heading,description,id]);
      return Response.json(await load(db,id));
    }
    const card=input(body); const cardId=Number(body.id); if(!card) return Response.json({error:"Enter valid statistic details."},{status:400});
    if(Number.isInteger(cardId)&&cardId>0) {
      const r=await db.query(`UPDATE cms_managment.statistics_cards SET icon=$1,value=$2,suffix=$3,label=$4,color=$5,sort_order=$6,updated_at=now() WHERE id=$7 AND branch_id IS NOT DISTINCT FROM $8 RETURNING id`,[card.icon,card.value,card.suffix,card.label,card.color,card.order,cardId,id]);
      if(!r.rows[0]) return Response.json({error:"Statistic not found."},{status:404});
    } else await db.query("INSERT INTO cms_managment.statistics_cards (icon,value,suffix,label,color,sort_order,branch_id) VALUES ($1,$2,$3,$4,$5,$6,$7)",[card.icon,card.value,card.suffix,card.label,card.color,card.order,id]);
    return Response.json(await load(db,id));
  } catch(e) { return fail(e); } finally { db.release(); }
}
export async function DELETE(request: Request) { const db=await getDatabasePool().connect(); try { const id=branchId(request), cardId=Number(new URL(request.url).searchParams.get("id")); if(Number.isNaN(id)||!Number.isInteger(cardId)||cardId<1) return Response.json({error:"Invalid statistic."},{status:400}); if(id!==null&&!await hasOverride(db,id)) return Response.json({error:"Create a branch override before editing these statistics."},{status:409}); const r=await db.query("DELETE FROM cms_managment.statistics_cards WHERE id=$1 AND branch_id IS NOT DISTINCT FROM $2 RETURNING id",[cardId,id]); if(!r.rows[0]) return Response.json({error:"Statistic not found."},{status:404}); return Response.json({deleted:true}); } catch(e) { return fail(e); } finally { db.release(); } }
