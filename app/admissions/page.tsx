"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState, type ChangeEvent } from "react";
import { useSearchParams } from "next/navigation";
import BranchSelector from "../branch-selector";
import { useAnimatedPresence } from "../use-animated-presence";

type Step = { description: string };
type AdmissionsContent = {
  subheading: string; heading: string; headingHighlight: string; description: string;
  buttonText: string; buttonLink: string; secondaryButtonText: string; secondaryButtonLink: string;
  badgeTitle: string; badgeYear: string; badgeLink: string; imageName: string; imagePreview: string;
  stepsEyebrow: string; stepsHeading: string; steps: Step[];
};
type Payload = { content: AdmissionsContent; scope: { branchId: number | null; source: "corporate" | "branch" } };
const defaults: AdmissionsContent = {
  subheading: "ADMISSIONS 2024 - 2025", heading: "A simple path to join the next generation", headingHighlight: "join",
  description: "The admissions experience is clear, welcoming, and action-oriented, matching the homepage style with quick steps, important checkpoints, and parent-friendly guidance.",
  buttonText: "Enquire Now", buttonLink: "#admission-enquiry", secondaryButtonText: "Plan Visit", secondaryButtonLink: "#campus-visit",
  badgeTitle: "ADMISSIONS", badgeYear: "2024 - 2025", badgeLink: "#admissions", imageName: "", imagePreview: "",
  stepsEyebrow: "ADMISSION STEPS", stepsHeading: "Admission Steps", steps: [
    { description: "Submit an enquiry for the preferred grade and campus." },
    { description: "Meet the counsellor to understand curriculum, facilities, and timings." },
    { description: "Complete student interaction or assessment where required." },
    { description: "Finish documentation and receive onboarding details." },
  ],
};
async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const data = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

export default function AdmissionsPage() {
  return <Suspense fallback={<main className="main-area"/>}><AdmissionsContentPage/></Suspense>;
}

function AdmissionsContentPage() {
  const params = useSearchParams();
  const isBranch = params.get("scope") === "branch";
  const branchId = params.get("branchId");
  const apiUrl = `/api/admissions-page${isBranch && branchId ? `?branchId=${encodeURIComponent(branchId)}` : ""}`;
  const backHref = isBranch ? `/?scope=branch${branchId ? `&branchId=${encodeURIComponent(branchId)}` : ""}` : "/";
  const [content, setContent] = useState<AdmissionsContent>(defaults);
  const [draft, setDraft] = useState<AdmissionsContent>(defaults);
  const [source, setSource] = useState<"corporate" | "branch">("corporate");
  const [mode, setMode] = useState<"hero" | "steps" | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const presence = useAnimatedPresence(open);
  const fallback = isBranch && Boolean(branchId) && source === "corporate";
  const branchRequired = isBranch && !branchId;
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { const result = await request<Payload>(apiUrl, { cache: "no-store" }); setContent(result.content); setDraft(result.content); setSource(result.scope.source); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to load Admissions content."); }
    finally { setLoading(false); }
  }, [apiUrl]);
  useEffect(() => { void load(); }, [load]);

  const edit = (target: "hero" | "steps") => { setMode(target); setDraft(structuredClone(content)); setError(""); setOpen(true); };
  const close = () => setOpen(false);
  const save = async () => {
    setBusy(true); setError("");
    try { const result = await request<Payload>(apiUrl, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft) }); setContent(result.content); setDraft(result.content); setSource(result.scope.source); close(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to save Admissions content."); }
    finally { setBusy(false); }
  };
  const customize = async () => {
    setBusy(true); setError("");
    try { const result = await request<Payload>(apiUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "createOverride" }) }); setContent(result.content); setDraft(result.content); setSource("branch"); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to customize Admissions content."); }
    finally { setBusy(false); }
  };
  const chooseImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget; const file = input.files?.[0]; if (!file) return;
    if (file.size > 5_000_000) { setError("Choose an image smaller than 5 MB."); input.value = ""; return; }
    setBusy(true); setError("");
    try { const form = new FormData(); form.set("image", file); form.set("folder", "admissions"); const result = await request<{ url: string }>("/api/uploads", { method: "POST", body: form }); setDraft((current) => ({ ...current, imageName: file.name, imagePreview: result.url })); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to upload the Admissions image."); }
    finally { setBusy(false); input.value = ""; }
  };
  const setStep = (index: number, value: string) => setDraft((current) => ({ ...current, steps: current.steps.map((step, stepIndex) => stepIndex === index ? { description: value } : step) }));

  return <main className="main-area about-content-page">
    <header className="topbar"><div className="breadcrumbs"><Link href={backHref}>CMS</Link><b>/</b><span>{isBranch ? "Branch" : "Corporate"}</span><b>/</b><strong>Admissions</strong></div><Link className="view-button" href={backHref}>Back to homepage</Link></header>
    <section className="page-heading"><div><p className="eyebrow">{isBranch ? "BRANCH" : "CORPORATE"} WEBSITE</p><h1>{isBranch ? "Branch Admissions content" : "Admissions content"}</h1><p className="subtitle">Manage the Admissions hero, enquiry links, image, and step-by-step guidance.</p></div>{isBranch && <BranchSelector/>}</section>
    <section className="sections-card" aria-labelledby="admissions-sections-title">
      <div className="card-heading"><div><p className="eyebrow">CONTENT MANAGEMENT</p><h2 id="admissions-sections-title">Admissions sections</h2></div><button className="banner-update-button" type="button" onClick={() => void load()} disabled={loading}>Refresh</button></div>
      {error && !open && <p className="feature-editor-message is-error" role="alert" style={{ margin: "12px 0" }}>{error}</p>}
      {branchRequired && <div className="content-source-note corporate" style={{ margin: "12px 0" }}>Select a branch to manage its Admissions content.</div>}
      {isBranch && !branchRequired && <div className={`content-source-note ${fallback ? "corporate" : "branch"}`} style={{ margin: "12px 0" }}>{fallback ? "Showing corporate Admissions content. Open a section to customize it for this branch." : "Showing branch-specific Admissions content."}</div>}
      {loading ? <div className="branch-overrides-empty">Loading Admissions content...</div> : <div className="section-list">
        <article className="section-row"><div className="section-icon violet"><ImageIcon/></div><div className="section-copy"><h3>Banner</h3><p>Admissions page introduction.</p></div><button className="edit-button" type="button" onClick={() => edit("hero")} disabled={busy || branchRequired}><EditIcon/><span>Edit</span></button></article>
        <article className="section-row"><div className="section-icon blue"><StepsIcon/></div><div className="section-copy"><h3>{content.stepsHeading}</h3><p>{content.steps.length} student admission steps.</p></div><button className="edit-button" type="button" onClick={() => edit("steps")} disabled={busy || branchRequired}><EditIcon/><span>Edit</span></button></article>
      </div>}
      <div className="card-footer"><span>Admissions page content</span><Link href={backHref}>Back to homepage <span aria-hidden="true">→</span></Link></div>
    </section>
    <footer className="page-footer"><span>© 2026 Sri Chaitanya Schools</span><span>CMS <i/> {isBranch ? "Branch" : "Corporate"}</span></footer>
    {presence.mounted && mode && <div className={`banner-modal-backdrop ${presence.className}`} onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) close(); }}><section className="banner-modal" role="dialog" aria-modal="true" aria-labelledby="admissions-edit-title">
      <header className="banner-modal-header"><div><p className="banner-modal-eyebrow">ADMISSIONS CONTENT</p><h2 id="admissions-edit-title">{mode === "hero" ? "Admissions banner" : "Admission steps"}</h2><p className="banner-modal-description">Edit the Admissions page {mode === "hero" ? "hero, links, and image." : "step headings and instructions."}</p></div><button className="banner-modal-close" type="button" aria-label="Close editor" onClick={close} disabled={busy}><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></header>
      <div className="banner-editor-list">{fallback && <p className="content-source-note corporate"><span>Showing corporate content. Customize only this section to make local changes.</span><button className="banner-new-button" type="button" onClick={() => void customize()} disabled={busy}>{busy ? "Creating..." : "Customize this section"}</button></p>}<fieldset disabled={busy || fallback} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}><article className="banner-editor-card"><div className="banner-form-grid">
        {mode === "hero" ? <>
          <label className="banner-field"><span>Badge / subheading</span><input value={draft.subheading} onChange={(event) => setDraft({ ...draft, subheading: event.target.value })}/></label>
          <label className="banner-field"><span>Main heading</span><input value={draft.heading} onChange={(event) => setDraft({ ...draft, heading: event.target.value })}/></label>
          <label className="banner-field"><span>Highlighted word</span><input value={draft.headingHighlight} onChange={(event) => setDraft({ ...draft, headingHighlight: event.target.value })}/></label>
          <label className="banner-field banner-subtext-field"><span>Description</span><textarea rows={3} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })}/></label>
          <label className="banner-field"><span>Primary button text</span><input value={draft.buttonText} onChange={(event) => setDraft({ ...draft, buttonText: event.target.value })}/></label>
          <label className="banner-field"><span>Primary button link</span><input value={draft.buttonLink} onChange={(event) => setDraft({ ...draft, buttonLink: event.target.value })}/></label>
          <label className="banner-field"><span>Secondary button text</span><input value={draft.secondaryButtonText} onChange={(event) => setDraft({ ...draft, secondaryButtonText: event.target.value })}/></label>
          <label className="banner-field"><span>Secondary button link</span><input value={draft.secondaryButtonLink} onChange={(event) => setDraft({ ...draft, secondaryButtonLink: event.target.value })}/></label>
          <label className="banner-field banner-image-field"><span>Banner image</span><div className="banner-upload-control"><div className="banner-image-preview" style={draft.imagePreview ? { backgroundImage: `url("${draft.imagePreview}")` } : undefined}>{!draft.imagePreview && <ImageIcon/>}</div><span className="banner-upload-copy"><strong>{draft.imageName || "Choose Admissions image"}</strong><small>PNG, JPG or WebP · max 5 MB</small></span><span className="banner-browse-button">Browse</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={chooseImage}/></div></label>
        </> : <>
          <label className="banner-field"><span>Steps badge</span><input value={draft.stepsEyebrow} onChange={(event) => setDraft({ ...draft, stepsEyebrow: event.target.value })}/></label>
          <label className="banner-field"><span>Steps heading</span><input value={draft.stepsHeading} onChange={(event) => setDraft({ ...draft, stepsHeading: event.target.value })}/></label>
          <div className="admission-steps-list"><div className="admission-steps-header"><div><strong>Admission steps</strong><small>Add and edit each step separately.</small></div><button className="banner-update-button" type="button" onClick={() => setDraft((current) => ({ ...current, steps: [...current.steps, { description: "" }] }))} disabled={draft.steps.length >= 20}>+ Add step</button></div>
            {draft.steps.map((step, index) => <div className="admission-step-row" key={index}><span className="admission-step-number">{String(index + 1).padStart(2, "0")}</span><textarea rows={2} aria-label={`Admission step ${index + 1}`} value={step.description} onChange={(event) => setStep(index, event.target.value)}/><button className="about-banner-link-remove" type="button" aria-label={`Remove step ${index + 1}`} onClick={() => setDraft((current) => ({ ...current, steps: current.steps.filter((_, itemIndex) => itemIndex !== index) }))} disabled={draft.steps.length <= 1}>×</button></div>)}
          </div>
        </>}
      </div></article></fieldset>
      {error && <p className="feature-editor-message is-error" role="alert">{error}</p>}</div>
      <footer className="banner-modal-footer"><button type="button" className="banner-cancel-button" onClick={close} disabled={busy}>Cancel</button><button type="button" className="banner-save-button" onClick={() => void save()} disabled={busy || fallback || (mode === "steps" && draft.steps.some((step) => !step.description.trim()))}>{busy ? "Saving..." : mode === "hero" ? "Save section" : "Save steps"}</button></footer>
    </section></div>}
  </main>;
}

function EditIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m15 5 4 4M4 20l4-.8L20 7a2.1 2.1 0 0 0-3-3L5 16z"/><path d="M13 20h8"/></svg>; }
function ImageIcon() { return <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>; }
function StepsIcon() { return <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h.01M3 12h.01M3 18h.01"/></svg>; }
