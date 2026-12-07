import type { PoolClient } from "pg";
import { getDatabasePool } from "@/lib/db";

type ContactBanner = { subheading: string; heading: string; headingHighlight: string; description: string; buttonText: string; buttonLink: string; secondaryButtonText: string; secondaryButtonLink: string; imageName: string; imagePreview: string };
type ContactCard = { id: number; title: string; value: string; description: string; link: string; order: number; corporateCardId?: number | null };
const bannerColumns = `subheading,heading,heading_highlight AS "headingHighlight",description,button_text AS "buttonText",button_link AS "buttonLink",secondary_button_text AS "secondaryButtonText",secondary_button_link AS "secondaryButtonLink",image_name AS "imageName",image_url AS "imagePreview"`;
const bannerDbColumns = `subheading,heading,heading_highlight,description,button_text,button_link,secondary_button_text,secondary_button_link,image_name,image_url`;
const cardColumns = `id,title,value,description,link,sort_order AS "order",corporate_card_id AS "corporateCardId"`;
const bannerDefaults: ContactBanner = { subheading: "CONTACT US", heading: "Talk to the team and plan your campus visit", headingHighlight: "visit", description: "Call, visit, or email our team for admission support.", buttonText: "Enquire Now", buttonLink: "#admission-enquiry", secondaryButtonText: "Plan Visit", secondaryButtonLink: "#campus-visit", imageName: "", imagePreview: "" };
const cardDefaults: Omit<ContactCard, "id">[] = [
  { title: "Call Admissions", value: "+91 40 2355 2555 / 56", description: "Speak with our admissions team.", link: "tel:+914023552555", order: 1 },
  { title: "Campus Address", value: "# 8-2-293/82/A, Road No. 36, Jubilee Hills, Hyderabad", description: "Visit the Sri Chaitanya School admissions desk.", link: "", order: 2 },
  { title: "Email Support", value: "info@srichaitanya.net", description: "Send your questions to our support team.", link: "mailto:info@srichaitanya.net", order: 3 },
  { title: "Visit Guidance", value: "Campus visits by appointment", description: "Book a campus walk-through and meet the counselling team.", link: "#campus-visit", order: 4 },
];
const bannerFields = ["subheading","heading","headingHighlight","description","buttonText","buttonLink","secondaryButtonText","secondaryButtonLink","imageName","imagePreview"] as const;
function branchId(request: Request) { const raw = new URL(request.url).searchParams.get("branchId"); if (!raw) return null; const id = Number(raw); return Number.isInteger(id) && id > 0 ? id : Number.NaN; }
function text(value: unknown) { return typeof value === "string" ? value.trim() : ""; }
function fail(error: unknown) { console.error("Contact CMS database error", error); return Response.json({ error: "Unable to update Contact content." }, { status: 500 }); }
async function hasOverride(db: PoolClient, id: number) { const result = await db.query("SELECT 1 FROM cms_managment.contact_page_content WHERE branch_id=$1 LIMIT 1", [id]); return Boolean(result.rows[0]); }
async function load(db: PoolClient, id: number | null) {
  const own = id !== null && await hasOverride(db, id), scope = own ? id : null;
  const [banner,cards] = await Promise.all([
    db.query<ContactBanner>(`SELECT ${bannerColumns} FROM cms_managment.contact_page_content WHERE branch_id IS NOT DISTINCT FROM $1`, [scope]),
    db.query<ContactCard>(`SELECT ${cardColumns} FROM cms_managment.contact_cards WHERE branch_id IS NOT DISTINCT FROM $1 ORDER BY sort_order,id`, [scope]),
  ]);
  return { banner: banner.rows[0] ?? bannerDefaults, cards: cards.rows.length ? cards.rows : (scope === null && id !== null ? cardDefaults.map((card,index) => ({ ...card,id:-(index+1) })) : cards.rows), scope: { branchId: id, source: own ? "branch" : "corporate" } };
}
function cardInput(body: Record<string, unknown>) { const title=text(body.title),value=text(body.value),description=text(body.description),link=text(body.link),order=Number(body.order); if(!title||!value||!Number.isInteger(order)||order<1)return null;return{title,value,description,link,order}; }
async function writable(db: PoolClient, id: number | null) { return id === null || hasOverride(db, id); }

export async function GET(request: Request) { const db=await getDatabasePool().connect();try{const id=branchId(request);if(Number.isNaN(id))return Response.json({error:"Invalid branch id."},{status:400});return Response.json(await load(db,id));}catch(error){return fail(error);}finally{db.release();} }

export async function POST(request: Request) {
  const db=await getDatabasePool().connect();
  try {
    const id=branchId(request);if(Number.isNaN(id))return Response.json({error:"Invalid branch id."},{status:400});const body=await request.json() as Record<string,unknown>;
    if(body.action==="createOverride"){
      if(id===null)return Response.json({error:"Select a branch first."},{status:400});await db.query("BEGIN");await db.query("SELECT pg_advisory_xact_lock($1)",[600_000+id]);const exists=await db.query("SELECT 1 FROM public.schools WHERE id=$1 AND status=1",[id]);if(!exists.rows[0]){await db.query("ROLLBACK");return Response.json({error:"Branch not found."},{status:404});}
      if(!await hasOverride(db,id)){await db.query(`INSERT INTO cms_managment.contact_page_content(id,${bannerDbColumns},branch_id) SELECT (SELECT coalesce(max(id),0)+1 FROM cms_managment.contact_page_content),${bannerDbColumns},$1 FROM cms_managment.contact_page_content WHERE branch_id IS NULL`,[id]);await db.query(`INSERT INTO cms_managment.contact_cards(title,value,description,link,sort_order,branch_id,corporate_card_id) SELECT title,value,description,link,sort_order,$1,id FROM cms_managment.contact_cards WHERE branch_id IS NULL`,[id]);}
      await db.query("COMMIT");return Response.json(await load(db,id),{status:201});
    }
    if(!await writable(db,id))return Response.json({error:"Customize Contact content for this branch before adding cards."},{status:409});const card=cardInput(body);if(!card)return Response.json({error:"Enter a title, value, and valid order."},{status:400});const result=await db.query<ContactCard>(`INSERT INTO cms_managment.contact_cards(title,value,description,link,sort_order,branch_id) VALUES($1,$2,$3,$4,$5,$6) RETURNING ${cardColumns}`,[card.title,card.value,card.description,card.link,card.order,id]);return Response.json({card:result.rows[0]},{status:201});
  }catch(error){await db.query("ROLLBACK").catch(()=>undefined);return fail(error);}finally{db.release();}
}

export async function PUT(request: Request) {
  const db=await getDatabasePool().connect();
  try {
    const id=branchId(request);if(Number.isNaN(id))return Response.json({error:"Invalid branch id."},{status:400});if(!await writable(db,id))return Response.json({error:"Customize Contact content for this branch before saving."},{status:409});const body=await request.json() as Record<string,unknown>;
    const banner=Object.fromEntries(bannerFields.map((field)=>[field,field==="imagePreview"&&typeof body[field]==="string"?body[field]:text(body[field])])) as Record<(typeof bannerFields)[number],string>;
    if(["subheading","heading","headingHighlight","description"].some((field)=>!banner[field as keyof typeof banner]))return Response.json({error:"Complete the banner text fields."},{status:400});if(banner.imagePreview.length>8_000_000)return Response.json({error:"Image URL is too long."},{status:400});
    const values:unknown[]=bannerFields.map((field)=>banner[field]);values.push(id);const result=await db.query<ContactBanner>(`UPDATE cms_managment.contact_page_content SET subheading=$1,heading=$2,heading_highlight=$3,description=$4,button_text=$5,button_link=$6,secondary_button_text=$7,secondary_button_link=$8,image_name=$9,image_url=$10,updated_at=now() WHERE branch_id IS NOT DISTINCT FROM $11 RETURNING ${bannerColumns}`,values);if(!result.rows[0])return Response.json({error:"Contact banner was not found."},{status:404});return Response.json({banner:result.rows[0]});
  }catch(error){return fail(error);}finally{db.release();}
}

export async function PATCH(request: Request) {
  const db=await getDatabasePool().connect();
  try { const id=branchId(request);if(Number.isNaN(id))return Response.json({error:"Invalid branch id."},{status:400});if(!await writable(db,id))return Response.json({error:"Customize Contact content for this branch before editing cards."},{status:409});const body=await request.json() as Record<string,unknown>,card=cardInput(body),cardId=Number(body.id);if(!Number.isInteger(cardId)||cardId<1||!card)return Response.json({error:"Invalid Contact card."},{status:400});const result=await db.query<ContactCard>(`UPDATE cms_managment.contact_cards SET title=$1,value=$2,description=$3,link=$4,sort_order=$5,updated_at=now() WHERE id=$6 AND branch_id IS NOT DISTINCT FROM $7 RETURNING ${cardColumns}`,[card.title,card.value,card.description,card.link,card.order,cardId,id]);if(!result.rows[0])return Response.json({error:"Contact card was not found."},{status:404});return Response.json({card:result.rows[0]}); }
  catch(error){return fail(error);}finally{db.release();}
}

export async function DELETE(request: Request) {
  const db=await getDatabasePool().connect();
  try { const url=new URL(request.url),id=branchId(request),cardId=Number(url.searchParams.get("id"));if(Number.isNaN(id)||!Number.isInteger(cardId)||cardId<1)return Response.json({error:"Invalid request."},{status:400});if(!await writable(db,id))return Response.json({error:"Customize Contact content for this branch before deleting cards."},{status:409});const result=await db.query("DELETE FROM cms_managment.contact_cards WHERE id=$1 AND branch_id IS NOT DISTINCT FROM $2 RETURNING id",[cardId,id]);if(!result.rows[0])return Response.json({error:"Contact card was not found."},{status:404});return Response.json({deleted:true}); }
  catch(error){return fail(error);}finally{db.release();}
}
