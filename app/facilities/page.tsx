"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState, type ChangeEvent } from "react";
import { useSearchParams } from "next/navigation";
import BranchSelector from "../branch-selector";
import { useAnimatedPresence } from "../use-animated-presence";

type Facility = { id: number; title: string; heading: string; description: string; imageName: string; imagePreview: string; order: number; corporateCardId?: number | null };
type FacilitySection = { eyebrow: string; heading: string; highlight: string; description: string; buttonText: string; buttonLink: string };
type FacilitiesData = { section: FacilitySection; cards: Facility[]; scope: { branchId: number | null; source: "corporate" | "branch" } };
const defaultSection: FacilitySection = { eyebrow: "WORLD CLASS FACILITIES", heading: "Spaces Built For", highlight: "Comfort And Growth", description: "Modern spaces that support learning, wellbeing, and student life.", buttonText: "Explore All Facilities", buttonLink: "#facilities" };
const emptyFacility = (order: number): Facility => ({ id: 0, title: "", heading: "", description: "", imageName: "", imagePreview: "", order });

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const payload = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || "Request failed.");
  return payload;
}

function facilityImage(url: string) {
  if (!url) return "";
  try {
    const parsed = new URL(url);
    const key = decodeURIComponent(parsed.pathname.slice(1));
    if (parsed.hostname.endsWith(".amazonaws.com") && key.startsWith("cms/facilities/")) return `/api/uploads?key=${encodeURIComponent(key)}`;
  } catch { return url; }
  return url;
}

export default function FacilitiesPage() {
  return <Suspense fallback={<main className="main-area"/>}><FacilitiesContent/></Suspense>;
}

function FacilitiesContent() {
  const params = useSearchParams();
  const isBranch = params.get("scope") === "branch";
  const branchId = params.get("branchId");
  const apiUrl = isBranch && branchId ? `/api/facilities?branchId=${encodeURIComponent(branchId)}` : "/api/facilities";
  const backHref = isBranch ? `/?scope=branch${branchId ? `&branchId=${encodeURIComponent(branchId)}` : ""}` : "/";
  const [data, setData] = useState<FacilitiesData>({ section: defaultSection, cards: [], scope: { branchId: null, source: "corporate" } });
  const [sectionDraft, setSectionDraft] = useState<FacilitySection>(defaultSection);
  const [facilityDraft, setFacilityDraft] = useState<Facility | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Facility | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorMode, setEditorMode] = useState<"section" | "facility" | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const editorPresence = useAnimatedPresence(editorOpen);
  const branchRequired = isBranch && !branchId;
  const fallback = isBranch && Boolean(branchId) && data.scope.source === "corporate";
  const openSectionEditor = () => { setFacilityDraft(null); setEditorMode("section"); setEditorOpen(true); setSectionDraft(data.section); setError(""); };
  const openFacilityEditor = (facility: Facility) => { setEditorMode("facility"); setFacilityDraft(facility); setEditorOpen(true); setError(""); };
  const closeEditor = () => setEditorOpen(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await requestJson<FacilitiesData>(apiUrl, { cache: "no-store" });
      setData(result);
      setSectionDraft(result.section);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load Facilities content.");
    } finally { setLoading(false); }
  }, [apiUrl]);

  useEffect(() => { void load(); }, [load]);

  const customize = async () => {
    setSaving(true); setError("");
    try {
      const result = await requestJson<FacilitiesData>(apiUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "createOverride" }) });
      setData(result); setSectionDraft(result.section);
      setFacilityDraft((current) => {
        if (!current || current.id === 0) return current;
        return result.cards.find((card) => card.corporateCardId === current.id) ?? null;
      });
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to customize this branch."); }
    finally { setSaving(false); }
  };

  const saveSection = async () => {
    setSaving(true); setError("");
    try {
      const result = await requestJson<{ section: FacilitySection }>(apiUrl, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "section", ...sectionDraft }) });
      setData((current) => ({ ...current, section: result.section })); setSectionDraft(result.section); setEditorOpen(false);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to save Facilities section."); }
    finally { setSaving(false); }
  };

  const uploadImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file || !facilityDraft) return;
    if (file.size > 5_000_000) { setError("Choose an image smaller than 5 MB."); input.value = ""; return; }
    setUploading(true); setError("");
    try {
      const form = new FormData(); form.set("image", file); form.set("folder", "facilities");
      const result = await requestJson<{ url: string }>("/api/uploads", { method: "POST", body: form });
      setFacilityDraft((current) => current ? { ...current, imageName: file.name, imagePreview: result.url } : current);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to upload facility image."); }
    finally { setUploading(false); input.value = ""; }
  };

  const saveFacility = async () => {
    if (!facilityDraft) return;
    setSaving(true); setError("");
    const isNew = facilityDraft.id === 0;
    try {
      const result = await requestJson<{ card: Facility }>(apiUrl, { method: isNew ? "POST" : "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(isNew ? facilityDraft : { kind: "card", ...facilityDraft }) });
      setData((current) => ({ ...current, cards: (isNew ? [...current.cards, result.card] : current.cards.map((card) => card.id === result.card.id ? result.card : card)).sort((a, b) => a.order - b.order || a.id - b.id) }));
      setFacilityDraft(null); setEditorOpen(false);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to save facility."); }
    finally { setSaving(false); }
  };

  const deleteFacility = async () => {
    if (!deleteTarget) return;
    setSaving(true); setError("");
    try {
      await requestJson<{ deleted: boolean }>(`${apiUrl}${apiUrl.includes("?") ? "&" : "?"}id=${deleteTarget.id}`, { method: "DELETE" });
      setData((current) => ({ ...current, cards: current.cards.filter((card) => card.id !== deleteTarget.id) })); setDeleteTarget(null);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to delete facility."); }
    finally { setSaving(false); }
  };

  return <main className="main-area">
    <header className="topbar"><div className="breadcrumbs"><Link href={backHref}>CMS</Link><b>/</b><span>{isBranch ? "Branch" : "Corporate"}</span><b>/</b><strong>Facilities</strong></div><Link className="view-button" href={backHref}>Back to homepage</Link></header>
    <section className="page-heading"><div><p className="eyebrow">{isBranch ? "BRANCH" : "CORPORATE"} WEBSITE</p><h1>{isBranch ? "Branch Facilities content" : "Facilities content"}</h1><p className="subtitle">{isBranch ? "Select a branch to manage Facilities overrides and corporate fallbacks." : "Manage the default Facilities content shown across branches."}</p></div>{isBranch && <BranchSelector/>}</section>
    <section className="sections-card"><div className="card-heading"><div><p className="eyebrow">CONTENT MANAGEMENT</p><h2>Facilities sections</h2></div><button className="banner-update-button" type="button" onClick={() => void load()} disabled={loading}>Refresh</button></div>
      {error && <p className="feature-editor-message is-error" role="alert">{error}</p>}
      {branchRequired && <div className="content-source-note corporate">Select a branch to manage its Facilities content.</div>}
      {isBranch && !branchRequired && <div className={`content-source-note ${fallback ? "corporate" : "branch"}`}>{fallback ? "Showing corporate Facilities content. Open a section to customize it for this branch." : "Showing branch-specific Facilities content."}</div>}
      <div className="section-list">
        <article className="section-row"><div className="section-icon violet"><FacilitiesIcon/></div><div className="section-copy"><h3>Banner</h3><p>{data.section.description || "Manage the Facilities banner content."}</p></div><button className="edit-button" type="button" onClick={() => { openSectionEditor(); }} disabled={loading || branchRequired}><EditIcon/><span>Edit</span></button></article>
      </div>

      <div className="about-content-group-heading"><div className="group-label">Content</div><div className="about-content-group-actions"><button className="about-content-action primary" type="button" onClick={() => openFacilityEditor(emptyFacility(data.cards.reduce((max, card) => Math.max(max, card.order), 0) + 1))} disabled={loading || branchRequired || saving}><span aria-hidden="true">+</span><span>Create content card</span></button></div></div><p className="about-content-description">Manage the Facilities content cards.</p>
      {loading ? <div className="branch-overrides-empty">Loading Facilities content...</div> : <div className="global-standards-card-list">{data.cards.map((card, index) => <article className="global-standards-card-row facility-row" key={card.id}><div className="facility-card-image" style={card.imagePreview ? { backgroundImage: `url("${facilityImage(card.imagePreview)}")` } : undefined}>{!card.imagePreview && <ImagePlaceholder/>}</div><div className="global-standards-card-copy"><small>Facility {index + 1} · Order {card.order}</small><strong>{card.title}</strong><p>{card.heading || "No heading provided."}</p><p>{card.description || "No description provided."}</p></div><div className="banner-table-actions"><button className="banner-update-button" type="button" onClick={() => openFacilityEditor({ ...card })} disabled={saving || branchRequired}>Edit</button><button className="banner-delete-button" type="button" onClick={() => setDeleteTarget(card)} disabled={saving || fallback || branchRequired}>Delete</button></div></article>)}{!data.cards.length && <div className="branch-overrides-empty">No facility cards yet. Use Create content card to add one.</div>}</div>}
    </section>
    {editorPresence.mounted && editorMode && <div className={`banner-modal-backdrop ${editorPresence.className}`} onMouseDown={(event) => { if (event.target === event.currentTarget && !saving && !uploading) closeEditor(); }}><section className="banner-modal" role="dialog" aria-modal="true" aria-labelledby="facilities-edit-title">
      <header className="banner-modal-header"><div><p className="banner-modal-eyebrow">FACILITIES CONTENT</p><h2 id="facilities-edit-title">{editorMode === "section" ? "Facilities banner" : facilityDraft?.id ? facilityDraft.title : "Create content card"}</h2><p className="banner-modal-description">Update the text, image, and details for this section.</p></div><button className="banner-modal-close" type="button" aria-label="Close editor" onClick={closeEditor} disabled={saving || uploading}><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></header>
      <div className="banner-editor-list">{error && <p className="feature-editor-message is-error" role="alert">{error}</p>}{fallback && <div className="content-source-note corporate"><span>Showing corporate content. Customize only this section to make local changes.</span><button className="banner-new-button" type="button" onClick={() => void customize()} disabled={saving}>{saving ? "Creating..." : "Customize this section"}</button></div>}
        {editorMode === "section" && <article className="banner-editor-card"><fieldset disabled={saving || fallback} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}><div className="banner-form-grid">
          <label className="banner-field"><span>Sub heading / badge text</span><input value={sectionDraft.eyebrow} onChange={(event) => setSectionDraft((current) => ({ ...current, eyebrow: event.target.value }))}/></label>
          <label className="banner-field"><span>Main heading</span><input value={sectionDraft.heading} onChange={(event) => setSectionDraft((current) => ({ ...current, heading: event.target.value }))}/></label>
          <label className="banner-field"><span>Highlighted heading</span><input value={sectionDraft.highlight} onChange={(event) => setSectionDraft((current) => ({ ...current, highlight: event.target.value }))}/></label>
          <label className="banner-field banner-subtext-field"><span>Section description</span><textarea rows={3} value={sectionDraft.description} onChange={(event) => setSectionDraft((current) => ({ ...current, description: event.target.value }))}/></label>
        </div></fieldset></article>}
        {editorMode === "facility" && facilityDraft && <article className="banner-editor-card"><fieldset disabled={saving || uploading || fallback} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}><div className="banner-form-grid">
          <label className="banner-field"><span>Facility title</span><input value={facilityDraft.title} onChange={(event) => setFacilityDraft((current) => current ? { ...current, title: event.target.value } : current)}/></label>
          <label className="banner-field"><span>Display order</span><input type="number" min="1" value={facilityDraft.order} onChange={(event) => setFacilityDraft((current) => current ? { ...current, order: Number(event.target.value) } : current)}/></label>
          <label className="banner-field banner-subtext-field"><span>Heading</span><input value={facilityDraft.heading} onChange={(event) => setFacilityDraft((current) => current ? { ...current, heading: event.target.value } : current)}/></label>
          <label className="banner-field banner-subtext-field"><span>Description</span><textarea rows={4} value={facilityDraft.description} onChange={(event) => setFacilityDraft((current) => current ? { ...current, description: event.target.value } : current)}/></label>
          <label className="banner-field banner-image-field"><span>Facility image</span><div className="banner-upload-control"><div className="banner-image-preview" style={facilityDraft.imagePreview ? { backgroundImage: `url("${facilityImage(facilityDraft.imagePreview)}")` } : undefined}>{!facilityDraft.imagePreview && <ImagePlaceholder/>}</div><span className="banner-upload-copy"><strong>{uploading ? "Uploading..." : facilityDraft.imageName || "Choose facility image"}</strong><small>PNG, JPG or WebP - max 5 MB</small></span><span className="banner-browse-button">Browse</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadImage} disabled={uploading}/></div></label>
        </div></fieldset></article>}
      </div>
      <footer className="banner-modal-footer"><button type="button" className="banner-cancel-button" onClick={closeEditor} disabled={saving || uploading}>Cancel</button><button type="button" className="banner-save-button" onClick={() => void (editorMode === "section" ? saveSection() : saveFacility())} disabled={saving || uploading || fallback || (editorMode === "facility" && (!facilityDraft?.title.trim() || !facilityDraft?.heading.trim()))}>{uploading ? "Uploading..." : saving ? "Saving..." : editorMode === "section" ? "Save section" : facilityDraft?.id ? "Update card" : "Create card"}</button></footer>
    </section></div>}    {deleteTarget && <div className="confirm-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setDeleteTarget(null); }}><section className="confirm-dialog" role="alertdialog" aria-modal="true"><div className="confirm-dialog-icon"><ImagePlaceholder/></div><div className="confirm-dialog-copy"><p>DELETE FACILITY</p><h2>Delete {deleteTarget.title}?</h2><span>This removes the facility from {isBranch ? "this branch" : "the corporate website"}.</span></div><div className="confirm-dialog-actions"><button className="confirm-dialog-cancel" type="button" onClick={() => setDeleteTarget(null)} disabled={saving}>Cancel</button><button className="confirm-dialog-delete" type="button" onClick={() => void deleteFacility()} disabled={saving}>{saving ? "Deleting..." : "Delete facility"}</button></div></section></div>}
  </main>;
}

function FacilitiesIcon() { return <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>; }
function EditIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m15 5 4 4M4 20l4-.8L20 7a2.1 2.1 0 0 0-3-3L5 16z"/><path d="M13 20h8"/></svg>; }
function ImagePlaceholder() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>; }
