"use client";

import Link from "next/link";
import { Suspense, useEffect, useState, type ChangeEvent } from "react";
import { useSearchParams } from "next/navigation";
import BranchSelector from "../branch-selector";
import { useAnimatedPresence } from "../use-animated-presence";
const aboutSections = ["Banner", "Who We Are", "Vision & Mission", "Management", "Our Journey", "Diversity"] as const;
type AboutSection = string;
type SectionContent = { eyebrow: string; heading: string; highlight: string; description: string; body: string; vision: string; values: string; growth: string; imageName: string; image: string; barLinks?: { label: string; url: string }[] };
type VisionMissionPoint = { heading: string; text: string };
type VisionMissionCard = { heading: string; description: string; imageName: string; image: string; points: VisionMissionPoint[] };
type VisionMissionContent = { vision: VisionMissionCard; mission: VisionMissionCard };
function displayAboutImage(url: string) { try { const parsed = new URL(url); const key = decodeURIComponent(parsed.pathname.slice(1)); if (parsed.hostname.endsWith(".amazonaws.com") && key.startsWith("cms/about/")) return `/api/uploads?key=${encodeURIComponent(key)}`; } catch { return url; } return url; }

const defaultVisionMissionContent: VisionMissionContent = {
  vision: { heading: "VISION", description: "We endeavour to be the right mentor for IIT-JEE aspirants, while also helping them develop a global perspective, with a keen interest in community life. We prepare students for competitive exams by providing in-depth knowledge of various subjects at an intermediate level.", imageName: "", image: "", points: [] },
  mission: { heading: "MISSION", description: "Our goal is to focus on the holistic development of each child, and to give them a competitive edge with the help of an extensive curriculum and dynamic teaching methodologies.", imageName: "", image: "", points: [{ heading: "Morals", text: "The ability to discriminate between right and wrong" }, { heading: "Values", text: "The unique beliefs and feelings of an individual" }, { heading: "Ethics", text: "The principles that define everyday behaviour" }, { heading: "Problem-solving Techniques", text: "The skill to resolve difficult issues" }, { heading: "Positive Attitude", text: "The highest indicator of a healthy personality" }] },
};

function parseVisionMissionContent(body: string): VisionMissionContent {
  try {
    const parsed = JSON.parse(body) as Partial<VisionMissionContent>;
    if (parsed.vision && parsed.mission) {
      const normalize = (card: Partial<VisionMissionCard>, fallback: VisionMissionCard): VisionMissionCard => ({ heading: typeof card.heading === "string" ? card.heading : fallback.heading, description: typeof card.description === "string" ? card.description : fallback.description, imageName: typeof card.imageName === "string" ? card.imageName : "", image: typeof card.image === "string" ? card.image : "", points: Array.isArray(card.points) ? card.points.filter((point): point is VisionMissionPoint => Boolean(point && typeof point.heading === "string" && typeof point.text === "string")) : [] });
      return { vision: normalize(parsed.vision, defaultVisionMissionContent.vision), mission: normalize(parsed.mission, defaultVisionMissionContent.mission) };
    }
  } catch { /* Existing plain text content is migrated into the Vision card below. */ }
  const legacy = body.trim();
  const vision = { ...defaultVisionMissionContent.vision, description: legacy && !legacy.toLowerCase().startsWith("add your vision") ? legacy : defaultVisionMissionContent.vision.description };
  return { vision, mission: { ...defaultVisionMissionContent.mission } };
}
function normalizeAboutDraft(section: string, content: SectionContent): SectionContent {
  return section === "Vision & Mission" ? { ...content, body: JSON.stringify(parseVisionMissionContent(content.body)) } : { ...content };
}

const initialContent: Record<string, SectionContent> = {
  Banner: { eyebrow: "ABOUT SRI CHAITANYA", heading: "ABOUT", highlight: "US", description: "A future-ready academic ecosystem built on vision, discipline, leadership, and opportunity.", body: "", vision: "Vision", values: "Values", growth: "Growth", imageName: "", image: "", barLinks: ["Who We Are", "Vision & Mission", "Management", "Our Journey", "Diversity"].map((label) => ({ label: label.toUpperCase(), url: `#${label.toLowerCase().replaceAll(" & ", "-").replaceAll(" ", "-")}` })) },
  "Who We Are": { eyebrow: "WHO WE ARE", heading: "A legacy of learning", highlight: "", description: "Learn about Sri Chaitanya and the people who make our school community special.", body: "Add the Who We Are content here.", vision: "", values: "", growth: "", imageName: "", image: "" },
  "Vision & Mission": { eyebrow: "OUR PURPOSE", heading: "Vision & Mission", highlight: "", description: "Share the vision and mission that guide our school.", body: "Add your vision and mission details here.", vision: "", values: "", growth: "", imageName: "", image: "" },
  Management: { eyebrow: "LEADERSHIP", heading: "Our Management", highlight: "", description: "Meet the leadership team guiding Sri Chaitanya Schools.", body: "Add management information here.", vision: "", values: "", growth: "", imageName: "", image: "" },
  "Our Journey": { eyebrow: "OUR JOURNEY", heading: "A journey of excellence", highlight: "", description: "Share the milestones that have shaped the school over the years.", body: "Add your school history and milestones here.", vision: "", values: "", growth: "", imageName: "", image: "" },
  Diversity: { eyebrow: "OUR COMMUNITY", heading: "Diversity & inclusion", highlight: "", description: "Celebrate the backgrounds and perspectives that make our community stronger.", body: "Add diversity and inclusion content here.", vision: "", values: "", growth: "", imageName: "", image: "" },
};


export default function AboutContentPage() {
  return <Suspense fallback={<main className="main-area about-content-page"/>}><AboutContent/></Suspense>;
}

function AboutContent() {
  const searchParams = useSearchParams();
  const isBranch = searchParams.get("scope") === "branch";
  const branchId = searchParams.get("branchId");
  const apiUrl = `/api/about-content${isBranch && branchId ? `?branchId=${encodeURIComponent(branchId)}` : ""}`;
  const scopeLabel = isBranch ? "Branch" : "Corporate";
  const homeHref = isBranch ? `/?scope=branch${branchId ? `&branchId=${encodeURIComponent(branchId)}` : ""}` : "/";
  const [sections, setSections] = useState<string[]>([...aboutSections]);
  const [editingSection, setEditingSection] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const editorPresence = useAnimatedPresence(editorOpen);
  const [isCreatingCard, setIsCreatingCard] = useState(false);
  const [content, setContent] = useState<Record<string, SectionContent>>(initialContent);
  const [sectionDraft, setSectionDraft] = useState<SectionContent | null>(null);
  const [navigationLabels, setNavigationLabels] = useState("");
  const [source, setSource] = useState<"corporate" | "branch">("corporate");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [branchOverrides, setBranchOverrides] = useState<string[]>([]);
  const contentLocked = !loaded;
  useEffect(() => {
    let active = true;
    setLoaded(false);
    fetch(apiUrl).then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.error || "Unable to load About Us content."); return data; })
      .then((data) => { if (!active) return; const nextContent: Record<string, SectionContent> = {}; const nextSections: string[] = []; const nextOverrides: string[] = []; for (const item of data.sections) { nextSections.push(item.key); nextContent[item.key] = { eyebrow:item.eyebrow,heading:item.heading,highlight:item.highlight,description:item.description,body:item.body,vision:item.vision,values:item.values,growth:item.growth,imageName:item.imageName,image:item.image,barLinks:item.barLinks??[] }; if (item.hasBranchOverride) nextOverrides.push(item.key); } setSections(nextSections); setContent(nextContent); setBranchOverrides(nextOverrides); setSource(nextOverrides.length ? "branch" : "corporate"); setError(""); setLoaded(true); })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Unable to load About Us content."); });
    return () => { active = false; };
  }, [apiUrl]);
  const contentHeading = "Content";
  const contentDescription = "Manage the About Us content sections.";
  const startEdit = (section: string) => { const draft = normalizeAboutDraft(section, content[section]); setIsCreatingCard(false); setEditingSection(section); setSectionDraft(draft); if (section === "Banner") setNavigationLabels((draft.barLinks ?? []).map((link) => link.label).join(" | ")); setEditorOpen(true); };
  const isSectionFallback = (section: string | null) => Boolean(isBranch && !isCreatingCard && section && !branchOverrides.includes(section));
  const createContentCard = () => { const draft = { eyebrow: "", heading: "", highlight: "", description: "", body: "", vision: "", values: "", growth: "", imageName: "", image: "" }; setIsCreatingCard(true); setEditingSection(`Content card ${sections.length}`); setSectionDraft(draft); setEditorOpen(true); };
  const closeEditor = () => setEditorOpen(false);
  const saveContent = async () => { if (!editingSection || !sectionDraft) return; let key = editingSection; if (isCreatingCard) { key = sectionDraft.heading.trim() || "New content card"; if (sections.includes(key)) { let suffix = 2; while (sections.includes(`${key} ${suffix}`)) suffix += 1; key = `${key} ${suffix}`; } } const barLinks = !isCreatingCard && editingSection === "Banner" ? navigationLabels.split("|").map((label) => label.trim()).filter(Boolean).map((label) => { const existingLink = sectionDraft.barLinks?.find((link) => link.label.trim().toLowerCase() === label.toLowerCase()); const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); return { label, url: existingLink?.url ?? `#${slug}` }; }) : sectionDraft.barLinks ?? []; setBusy(true); setError(""); try { const response = await fetch(apiUrl,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({key,...sectionDraft,barLinks,createCard:isCreatingCard,sortOrder:isCreatingCard?sections.length+1:Math.max(1,sections.indexOf(key)+1)})});const data=await response.json();if(!response.ok)throw new Error(data.error||"Unable to save About Us content.");const nextContent:Record<string,SectionContent>={};const nextSections:string[]=[];const nextOverrides:string[]=[];for(const item of data.sections){nextSections.push(item.key);nextContent[item.key]={eyebrow:item.eyebrow,heading:item.heading,highlight:item.highlight,description:item.description,body:item.body,vision:item.vision,values:item.values,growth:item.growth,imageName:item.imageName,image:item.image,barLinks:item.barLinks??[]};if(item.hasBranchOverride)nextOverrides.push(item.key);}setSections(nextSections);setContent(nextContent);setBranchOverrides(nextOverrides);setSource(nextOverrides.length?"branch":"corporate");closeEditor();}catch(reason){setError(reason instanceof Error?reason.message:"Unable to save About Us content.");}finally{setBusy(false);} };
  const selectSectionImage = async (event: ChangeEvent<HTMLInputElement>) => { const file=event.currentTarget.files?.[0];if(!file)return;setBusy(true);setError("");try{const form=new FormData();form.set("image",file);form.set("folder","about");const response=await fetch("/api/uploads",{method:"POST",body:form});const data=await response.json();if(!response.ok)throw new Error(data.error||"Unable to upload image.");setSectionDraft((current)=>current?{...current,imageName:file.name,image:data.url}:current);}catch(reason){setError(reason instanceof Error?reason.message:"Unable to upload image.");}finally{setBusy(false);} };
  const selectVisionMissionImage = async (event: ChangeEvent<HTMLInputElement>, cardKey: "vision" | "mission") => { const input=event.currentTarget;const file=input.files?.[0];if(!file||!sectionDraft)return;setBusy(true);setError("");try{const form=new FormData();form.set("image",file);form.set("folder","about");const response=await fetch("/api/uploads",{method:"POST",body:form});const data=await response.json();if(!response.ok)throw new Error(data.error||"Unable to upload image.");setSectionDraft((current)=>{if(!current)return current;const content=parseVisionMissionContent(current.body);return{...current,body:JSON.stringify({...content,[cardKey]:{...content[cardKey],imageName:file.name,image:data.url}})};});}catch(reason){setError(reason instanceof Error?reason.message:"Unable to upload image.");}finally{setBusy(false);input.value="";} };
  const customizeBranch = async () => { if (!editingSection) return; setBusy(true);setError("");try{const response=await fetch(apiUrl,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"createOverride",key:editingSection})});const data=await response.json();if(!response.ok)throw new Error(data.error);const nextContent:Record<string,SectionContent>={};const nextSections:string[]=[];const nextOverrides:string[]=[];for(const item of data.sections){nextSections.push(item.key);nextContent[item.key]={eyebrow:item.eyebrow,heading:item.heading,highlight:item.highlight,description:item.description,body:item.body,vision:item.vision,values:item.values,growth:item.growth,imageName:item.imageName,image:item.image,barLinks:item.barLinks??[]};if(item.hasBranchOverride)nextOverrides.push(item.key);}setSections(nextSections);setContent(nextContent);setBranchOverrides(nextOverrides);setSource(nextOverrides.length?"branch":"corporate");if(data.sections.find((item:{key:string})=>item.key===editingSection)){const draft=normalizeAboutDraft(editingSection,nextContent[editingSection]);setSectionDraft(draft);if(editingSection==="Banner")setNavigationLabels((draft.barLinks??[]).map((link)=>link.label).join(" | "));}}catch(reason){setError(reason instanceof Error?reason.message:"Unable to customize this branch.");}finally{setBusy(false);} };

  return <main className="main-area about-content-page">
    <header className="topbar"><div className="breadcrumbs"><Link href={homeHref}>CMS</Link><b>/</b><span>{scopeLabel}</span><b>/</b><strong>About Us</strong></div><Link className="view-button" href={homeHref}>Back to homepage</Link></header>
    <section className="page-heading"><div><p className="eyebrow">{scopeLabel.toUpperCase()} WEBSITE</p><h1>{isBranch ? "Branch About Us content" : "About Us content"}</h1><p className="subtitle">{isBranch ? "Select a branch to manage About Us overrides and corporate fallbacks." : "Manage the default About Us content shown across branches."}</p></div>{isBranch && <BranchSelector/>}</section>
    <section className="sections-card" aria-labelledby="about-sections-title">
      <div className="card-heading"><div><p className="eyebrow">CONTENT MANAGEMENT</p><h2 id="about-sections-title">About Us sections</h2></div></div>
      {error && <p className="feature-editor-message is-error" role="alert" style={{ margin: "12px 0" }}>{error}</p>}
      {isBranch && <div className={`content-source-note ${source}`} style={{ margin: "12px 0" }}>{source === "branch" ? "Some About Us sections have branch overrides; other sections still use corporate content." : "Showing corporate About Us content. Open a section to customize it for this branch."}</div>}
      <div className="section-list">{sections.slice(0, 1).map((section) => <article className="section-row" key={section}><div className="section-icon violet"><AboutSectionIcon section={section}/></div><div className="section-copy"><h3>{section}</h3><p>{content[section]?.description}</p></div><button className="edit-button" type="button" onClick={() => startEdit(section)} disabled={!loaded || busy}><EditIcon/><span>Edit</span></button></article>)}</div>
      <div className="about-content-group-heading"><div className="group-label">{contentHeading}</div><div className="about-content-group-actions"><button type="button" className="about-content-action primary" onClick={createContentCard} disabled={busy || contentLocked}><span aria-hidden="true">+</span><span>Create content card</span></button></div></div>
      {contentDescription && <p className="about-content-description">{contentDescription}</p>}
      <div className="section-list">{sections.slice(1).map((section, index) => <article className="section-row" key={`${section}-${index}`}><div className={`section-icon ${["blue", "indigo", "pink", "violet", "blue"][index % 5]}`}><AboutSectionIcon section={section}/></div><div className="section-copy"><h3>{section}</h3><p>{content[section]?.description}</p></div><button className="edit-button" type="button" onClick={() => startEdit(section)} disabled={!loaded || busy}><EditIcon/><span>Edit</span></button></article>)}</div>
      <div className="card-footer"><span>About Us page content</span><Link href={homeHref}>Back to homepage <span aria-hidden="true">→</span></Link></div>
    </section>
    <footer className="page-footer"><span>© 2026 Sri Chaitanya Schools</span><span>CMS <i/> {scopeLabel}</span></footer>
    {editorPresence.mounted && editingSection && sectionDraft && <div className={`banner-modal-backdrop ${editorPresence.className}`} onMouseDown={(event) => { if (event.target === event.currentTarget) closeEditor(); }}><section className="banner-modal" role="dialog" aria-modal="true" aria-labelledby="about-section-edit-title">
      <header className="banner-modal-header"><div><p className="banner-modal-eyebrow">ABOUT US CONTENT</p><h2 id="about-section-edit-title">{isCreatingCard ? "Create content card" : editingSection === "Banner" ? "About Us banner" : editingSection}</h2><p className="banner-modal-description">Update the text and details for this section.</p></div><button type="button" className="banner-modal-close" aria-label="Close editor" onClick={closeEditor}>×</button></header>
      <div className="banner-editor-list">{error && <p className="feature-editor-message is-error" role="alert">{error}</p>}{isSectionFallback(editingSection) && <div className="content-source-note corporate"><span>Showing corporate content. Customize only this section to make local changes.</span><button type="button" className="banner-new-button" onClick={customizeBranch} disabled={busy || !loaded}>{busy ? "Creating..." : "Customize this section"}</button></div>}<article className="banner-editor-card"><fieldset disabled={contentLocked || busy || isSectionFallback(editingSection)} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}><div className="banner-form-grid">
        <label className="banner-field"><span>Sub heading / badge text</span><input value={sectionDraft.eyebrow} onChange={(event) => setSectionDraft({ ...sectionDraft, eyebrow: event.target.value })}/></label>
        <label className="banner-field"><span>Main heading</span><input value={sectionDraft.heading} onChange={(event) => setSectionDraft({ ...sectionDraft, heading: event.target.value })}/></label>
        {!isCreatingCard && editingSection === "Banner" && <label className="banner-field"><span>Highlighted heading</span><input value={sectionDraft.highlight} onChange={(event) => setSectionDraft({ ...sectionDraft, highlight: event.target.value })}/></label>}
        <label className="banner-field banner-subtext-field"><span>Section description</span><textarea rows={3} value={sectionDraft.description} onChange={(event) => setSectionDraft({ ...sectionDraft, description: event.target.value })}/></label>
        {!isCreatingCard && editingSection === "Vision & Mission" ? <VisionMissionFields body={sectionDraft.body} disabled={busy} onChange={(body) => setSectionDraft((current) => current ? { ...current, body } : current)} onUpload={selectVisionMissionImage}/> : (isCreatingCard || editingSection !== "Banner") && <label className="banner-field banner-subtext-field"><span>Content</span><textarea rows={7} value={sectionDraft.body} onChange={(event) => setSectionDraft({ ...sectionDraft, body: event.target.value })}/></label>}
        {!isCreatingCard && editingSection === "Banner" && <label className="banner-field banner-subtext-field"><span>Navigation labels (separate with |)</span><textarea rows={2} value={navigationLabels} onChange={(event) => setNavigationLabels(event.target.value)} placeholder="WHO WE ARE | VISION & MISSION | MANAGEMENT"/></label>}
        {editingSection !== "Vision & Mission" && editingSection !== "Banner" && <label className="banner-field banner-image-field"><span>Section image</span><div className="banner-upload-control"><div className="banner-image-preview" style={sectionDraft.image ? { backgroundImage: `url("${displayAboutImage(sectionDraft.image)}")` } : undefined}>{!sectionDraft.image && <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>}</div><span className="banner-upload-copy"><strong>{sectionDraft.imageName || "Choose section image"}</strong><small>PNG, JPG or WebP</small></span><span className="banner-browse-button">Browse</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={selectSectionImage} disabled={busy}/></div></label>}
      </div></fieldset></article></div>
      <footer className="banner-modal-footer"><button type="button" className="banner-cancel-button" onClick={closeEditor} disabled={busy}>Cancel</button><button type="button" className="banner-save-button" onClick={saveContent} disabled={busy || contentLocked || isSectionFallback(editingSection)}>{busy ? "Saving..." : isCreatingCard ? "Create card" : "Save section"}</button></footer>
    </section></div>}
    </main>;
}

function VisionMissionFields({ body, disabled, onChange, onUpload }: { body: string; disabled: boolean; onChange: (body: string) => void; onUpload: (event: ChangeEvent<HTMLInputElement>, card: "vision" | "mission") => void }) {
  const content = parseVisionMissionContent(body);
  const updateCard = (key: "vision" | "mission", update: (card: VisionMissionCard) => VisionMissionCard) => onChange(JSON.stringify({ ...content, [key]: update(content[key]) }));
  return <div className="about-vm-grid">{(["vision", "mission"] as const).map((key) => {
    const card = content[key];
    return <section className="about-vm-editor-card" key={key}>
      <div className="about-vm-editor-heading"><strong>{key === "vision" ? "Vision card" : "Mission card"}</strong><small>Manage this card's heading, description, image, and detail points.</small></div>
      <label className="banner-field"><span>Card heading</span><input value={card.heading} onChange={(event) => updateCard(key, (current) => ({ ...current, heading: event.target.value }))}/></label>
      <label className="banner-field"><span>Description</span><textarea rows={4} value={card.description} onChange={(event) => updateCard(key, (current) => ({ ...current, description: event.target.value }))}/></label>
      <label className="banner-field banner-image-field"><span>Card image</span><div className="banner-upload-control"><div className="banner-image-preview" style={card.image ? { backgroundImage: `url("${displayAboutImage(card.image)}")` } : undefined}>{!card.image && <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>}</div><span className="banner-upload-copy"><strong>{card.imageName || "Choose card image"}</strong><small>PNG, JPG or WebP</small></span><span className="banner-browse-button">Browse</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => onUpload(event, key)} disabled={disabled}/></div></label>
      <div className="about-vm-points"><div className="about-vm-points-heading"><div><strong>Detail points</strong><small>Blue point headings and their supporting text.</small></div><button type="button" className="about-content-action" onClick={() => updateCard(key, (current) => ({ ...current, points: [...current.points, { heading: "", text: "" }] }))} disabled={disabled}>+ Add point</button></div>
        {card.points.map((point, index) => <div className="about-vm-point" key={`${key}-point-${index}`}><label className="banner-field"><span>Point heading</span><input value={point.heading} onChange={(event) => updateCard(key, (current) => ({ ...current, points: current.points.map((item, itemIndex) => itemIndex === index ? { ...item, heading: event.target.value } : item) }))}/></label><label className="banner-field"><span>Supporting text</span><input value={point.text} onChange={(event) => updateCard(key, (current) => ({ ...current, points: current.points.map((item, itemIndex) => itemIndex === index ? { ...item, text: event.target.value } : item) }))}/></label><button type="button" className="about-banner-link-remove" aria-label={`Remove ${key} point ${index + 1}`} onClick={() => updateCard(key, (current) => ({ ...current, points: current.points.filter((_, itemIndex) => itemIndex !== index) }))} disabled={disabled}>×</button></div>)}
      </div>
    </section>;
  })}</div>;
}

function EditIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m15 5 4 4M4 20l4-.8L20 7a2.1 2.1 0 0 0-3-3L5 16z"/><path d="M13 20h8"/></svg>; }

function AboutSectionIcon({ section }: { section: AboutSection }) {
  if (section === "Banner") return <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>;
  if (section === "Vision & Mission") return <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></svg>;
  if (section === "Management") return <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2"/><path d="M3 20v-1a6 6 0 0 1 12 0v1m2-6a5 5 0 0 1 4 5v1"/></svg>;
  if (section === "Our Journey") return <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12h5l3-8 4 16 3-8h3"/></svg>;
  if (section === "Diversity") return <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></svg>;
  return <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22zM4 5.5V22m5-14h7m-7 4h7"/></svg>;
}
