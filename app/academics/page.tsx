"use client";

import Link from "next/link";
import { Suspense, useEffect, useState, type ChangeEvent } from "react";
import { useSearchParams } from "next/navigation";
import BranchSelector from "../branch-selector";
import { useAnimatedPresence } from "../use-animated-presence";

type AcademicSection = { id: number; key: string; eyebrow: string; heading: string; highlight: string; description: string; body: string; imageName: string; image: string; sortOrder: number; hasBranchOverride?: boolean };
const sectionKeys = ["Academics Banner", "Primary Education", "High School Education"];
const emptySection: AcademicSection = { id: 0, key: "", eyebrow: "", heading: "", highlight: "", description: "", body: "", imageName: "", image: "", sortOrder: 1 };
function imageUrl(url: string) { try { const parsed = new URL(url); const key = decodeURIComponent(parsed.pathname.slice(1)); if (parsed.hostname.endsWith(".amazonaws.com") && key.startsWith("cms/academics/")) return `/api/uploads?key=${encodeURIComponent(key)}`; } catch { return url; } return url; }
const academicContentLabels = ["PHILOSOPHY", "CURRICULUM", "OBJECTIVES"] as const;
const emptyAcademicPoint = "__ACADEMIC_EMPTY_POINT__";
function parseAcademicContent(value: string) {
  const normalized = value.replaceAll("\\n", "\n");
  const result: Record<string, string> = { PHILOSOPHY: "", CURRICULUM: "", OBJECTIVES: "" };
  let active = "";
  for (const line of normalized.split("\n")) {
    const match = line.match(/^\s*(PHILOSOPHY|CURRICULUM|OBJECTIVES)\s*:\s*(.*)$/i);
    if (match) { active = match[1].toUpperCase(); result[active] = match[2]; }
    else if (active) result[active] = [result[active], line].filter(Boolean).join("\n");
    else if (line.trim()) result.PHILOSOPHY = [result.PHILOSOPHY, line].filter(Boolean).join("\n");
  }
  return result;
}

export default function AcademicsPage() { return <Suspense fallback={<main className="main-area"/>}><AcademicsEditor/></Suspense>; }

function AcademicsEditor() {
  const params = useSearchParams();
  const isBranch = params.get("scope") === "branch";
  const branchId = params.get("branchId");
  const apiUrl = `/api/academics-content${isBranch && branchId ? `?branchId=${encodeURIComponent(branchId)}` : ""}`;
  const backHref = isBranch ? `/?scope=branch${branchId ? `&branchId=${encodeURIComponent(branchId)}` : ""}` : "/";
  const [sections, setSections] = useState<AcademicSection[]>([]);
  const [draft, setDraft] = useState<AcademicSection>(emptySection);
  const [editing, setEditing] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const editorOpen = editing !== null;
  const presence = useAnimatedPresence(editorOpen);
  const load = async () => {
    setLoading(true); setError("");
    try { const response = await fetch(apiUrl, { cache: "no-store" }); const data = await response.json(); if (!response.ok) throw new Error(data.error || "Unable to load Academics content."); setSections(data.sections); setOverrides(data.sections.filter((item: AcademicSection) => item.hasBranchOverride).map((item: AcademicSection) => item.key)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to load Academics content."); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, [apiUrl]);
  const openEditor = (key: string) => { const section = sections.find((item) => item.key === key); if (section) { setDraft({ ...section }); setEditing(key); setError(""); } };
  const closeEditor = () => setEditing(null);
  const customize = async () => {
    if (!editing) return;
    setBusy(true); setError("");
    try { const response = await fetch(apiUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "createOverride", key: editing }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error || "Unable to customize this section."); setSections(data.sections); setOverrides(data.sections.filter((item: AcademicSection) => item.hasBranchOverride).map((item: AcademicSection) => item.key)); const updated = data.sections.find((item: AcademicSection) => item.key === editing); if (updated) setDraft({ ...updated }); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to customize this section."); }
    finally { setBusy(false); }
  };
  const save = async () => {
    if (!editing) return;
    setBusy(true); setError("");
    try { const parts = parseAcademicContent(draft.body); parts.OBJECTIVES = parts.OBJECTIVES.split("\n").filter((point) => point !== emptyAcademicPoint && point.trim()).join("\n"); const payload = { ...draft, body: academicContentLabels.map((label) => `${label}: ${parts[label]}`).join("\n") }; const response = await fetch(apiUrl, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }); const data = await response.json(); if (!response.ok) throw new Error(data.error || "Unable to save Academics content."); setSections(data.sections); setOverrides(data.sections.filter((item: AcademicSection) => item.hasBranchOverride).map((item: AcademicSection) => item.key)); closeEditor(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to save Academics content."); }
    finally { setBusy(false); }
  };
  const uploadImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]; if (!file) return;
    setBusy(true); setError("");
    try { const form = new FormData(); form.set("image", file); form.set("folder", "academics"); const response = await fetch("/api/uploads", { method: "POST", body: form }); const data = await response.json(); if (!response.ok) throw new Error(data.error || "Unable to upload image."); setDraft((current) => ({ ...current, imageName: file.name, image: data.url })); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to upload image."); }
    finally { setBusy(false); event.currentTarget.value = ""; }
  };
  const updateContentParts = (next: Record<string, string>) => setDraft((current) => ({ ...current, body: academicContentLabels.map((label) => `${label}: ${next[label]}`).join("\n") }));
  const updateAcademicPoint = (label: typeof academicContentLabels[number], index: number, value: string) => { const parts = parseAcademicContent(draft.body); const points = parts[label].split("\n"); points[index] = value || emptyAcademicPoint; updateContentParts({ ...parts, [label]: points.join("\n") }); };
  const changeAcademicPointCount = (label: typeof academicContentLabels[number], index?: number) => { const parts = parseAcademicContent(draft.body); const points = parts[label].split("\n"); if (typeof index === "number") points.splice(index, 1); else points.push(emptyAcademicPoint); updateContentParts({ ...parts, [label]: points.join("\n") }); };
  const fallback = Boolean(isBranch && editing && !overrides.includes(editing));
  return <main className="main-area">
    <header className="topbar"><div className="breadcrumbs"><Link href={backHref}>CMS</Link><b>/</b><span>{isBranch ? "Branch" : "Corporate"}</span><b>/</b><strong>Academics</strong></div><Link className="view-button" href={backHref}>Back to homepage</Link></header>
    <section className="page-heading"><div><p className="eyebrow">{isBranch ? "BRANCH" : "CORPORATE"} WEBSITE</p><h1>{isBranch ? "Branch Academics content" : "Academics content"}</h1><p className="subtitle">Manage the Academics hero, Primary Education, and High School content.</p></div>{isBranch && <BranchSelector/>}</section>
    <section className="sections-card"><div className="card-heading"><div><p className="eyebrow">CONTENT MANAGEMENT</p><h2>Academics sections</h2></div><button className="banner-update-button" type="button" onClick={() => void load()} disabled={loading}>Refresh</button></div>
      {error && !editorOpen && <p className="feature-editor-message is-error" role="alert">{error}</p>}
      {isBranch && <div className={`content-source-note ${overrides.length ? "branch" : "corporate"}`} style={{ margin: "12px 0" }}>{overrides.length ? "Some Academics sections use branch overrides; other sections use corporate content." : "Academics content is using corporate defaults. Edit a section to customize it for this branch."}</div>}
      {loading ? <div className="branch-overrides-empty">Loading Academics content...</div> : <><div className="section-list">{sectionKeys.slice(0, 1).map((key) => { const section = sections.find((item) => item.key === key); if (!section) return null; return <article className="section-row" key={key}><div className="section-icon violet"><AcademicBannerIcon/></div><div className="section-copy"><h3>Banner</h3><p>{section.description}</p></div><button className="edit-button" type="button" onClick={() => openEditor(key)}><EditIcon/><span>Edit</span></button></article>; })}</div><div className="group-label">Content</div><p className="about-content-description">Manage the Academics content sections.</p><div className="section-list">{sectionKeys.slice(1).map((key, index) => { const section = sections.find((item) => item.key === key); if (!section) return null; return <article className="section-row" key={key}><div className={`section-icon ${index === 0 ? "blue" : "indigo"}`}><AcademicIcon index={index + 1}/></div><div className="section-copy"><h3>{section.key}</h3><p>{section.description}</p></div><button className="edit-button" type="button" onClick={() => openEditor(key)}><EditIcon/><span>Edit</span></button></article>; })}</div></>}
    </section>
    {presence.mounted && editing && <div className={`banner-modal-backdrop ${presence.className}`} onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) closeEditor(); }}><section className="banner-modal" role="dialog" aria-modal="true" aria-labelledby="academic-edit-title"><header className="banner-modal-header"><div><p className="banner-modal-eyebrow">ACADEMICS CONTENT</p><h2 id="academic-edit-title">{editing}</h2><p className="banner-modal-description">Update the text and details for this section.</p></div><button type="button" className="banner-modal-close" aria-label="Close editor" onClick={closeEditor} disabled={busy}>×</button></header>
      <div className="banner-editor-list">{error && <p className="feature-editor-message is-error" role="alert">{error}</p>}{fallback && <div className="content-source-note corporate"><span>Showing corporate content. Customize only this section to make local changes.</span><button type="button" className="banner-new-button" onClick={customize} disabled={busy}>{busy ? "Creating..." : "Customize this section"}</button></div>}
        <article className="banner-editor-card"><fieldset disabled={busy || fallback} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}><div className="banner-form-grid"><label className="banner-field"><span>Sub heading / badge text</span><input value={draft.eyebrow} onChange={(event) => setDraft({ ...draft, eyebrow: event.target.value })}/></label><label className="banner-field"><span>Main heading</span><input value={draft.heading} onChange={(event) => setDraft({ ...draft, heading: event.target.value })}/></label>{editing === "Academics Banner" && <label className="banner-field"><span>Highlighted heading</span><input value={draft.highlight} onChange={(event) => setDraft({ ...draft, highlight: event.target.value })}/></label>}<label className="banner-field banner-subtext-field"><span>Section description</span><textarea rows={3} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })}/></label>{editing === "Academics Banner" ? <label className="banner-field banner-subtext-field"><span>Navigation labels (separate with |)</span><textarea rows={2} value={draft.body} onChange={(event) => setDraft({ ...draft, body: event.target.value })}/></label> : <>{academicContentLabels.map((label) => {
          if ((editing === "Primary Education" || editing === "High School Education") && label !== "OBJECTIVES") {
            const content = parseAcademicContent(draft.body)[label];
            return <label className="banner-field banner-subtext-field" key={label}><span>{label.charAt(0) + label.slice(1).toLowerCase()}</span><textarea rows={label === "CURRICULUM" ? 5 : 3} value={content} onChange={(event) => updateContentParts({ ...parseAcademicContent(draft.body), [label]: event.target.value })} placeholder={`Enter ${label.toLowerCase()} description`}/></label>;
          }
          if (editing === "High School Education" && label === "OBJECTIVES") return null;
          const points = parseAcademicContent(draft.body)[label].split("\n");
          return <section className="academic-points-section" key={label}><div className="academic-objectives-heading"><div><strong>{label.charAt(0) + label.slice(1).toLowerCase()}</strong><small>Add and edit each point separately.</small></div><button type="button" className="about-content-action" onClick={() => changeAcademicPointCount(label)}>+ Add point</button></div><div className="academic-objective-list">{points.map((point, index) => <div className="academic-objective-row" key={`${label}-${index}`}><span className="academic-objective-index">{index + 1}</span><input aria-label={`${label} point ${index + 1}`} value={point === emptyAcademicPoint ? "" : point} onChange={(event) => updateAcademicPoint(label, index, event.target.value)} placeholder={`Enter ${label.toLowerCase()} point`}/><button type="button" className="about-banner-link-remove" aria-label={`Remove ${label.toLowerCase()} point ${index + 1}`} onClick={() => changeAcademicPointCount(label, index)} disabled={points.length <= 1}>×</button></div>)}</div></section>;
        })}</>}{editing !== "Academics Banner" && <label className="banner-field banner-image-field"><span>Section image</span><div className="banner-upload-control"><div className="banner-image-preview" style={draft.image ? { backgroundImage: `url("${imageUrl(draft.image)}")` } : undefined}>{!draft.image && <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>}</div><span className="banner-upload-copy"><strong>{draft.imageName || "Choose section image"}</strong><small>PNG, JPG or WebP</small></span><span className="banner-browse-button">Browse</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadImage}/></div></label>}</div></fieldset></article>
      </div><footer className="banner-modal-footer"><button className="banner-cancel-button" type="button" onClick={closeEditor} disabled={busy}>Cancel</button><button className="banner-save-button" type="button" onClick={save} disabled={busy || fallback}>{busy ? "Saving..." : "Save section"}</button></footer></section></div>}
  </main>;
}

function AcademicBannerIcon() { return <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>; }
function AcademicIcon({ index }: { index: number }) { if (index === 1) return <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22zM4 5.5V22m5-14h7m-7 4h7"/></svg>; if (index === 2) return <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></svg>; return <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m2 9 10-5 10 5-10 5z"/><path d="M6 11v6c4 3 8 3 12 0v-6m4-2v7"/></svg>; }
function EditIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m15 5 4 4M4 20l4-.8L20 7a2.1 2.1 0 0 0-3-3L5 16z"/><path d="M13 20h8"/></svg>; }


