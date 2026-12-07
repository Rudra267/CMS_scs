"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState, type ChangeEvent } from "react";
import { useSearchParams } from "next/navigation";
import BranchSelector from "../branch-selector";
import { useAnimatedPresence, useAnimatedValuePresence } from "../use-animated-presence";

type GalleryBanner = {
  subheading: string; heading: string; headingHighlight: string; description: string;
  buttonText: string; buttonLink: string; secondaryButtonText: string; secondaryButtonLink: string;
  imageName: string; imagePreview: string;
};
type GalleryCard = { id: number; title: string; category: string; imageName: string; imagePreview: string; order: number; corporateCardId?: number | null };
type GalleryPayload = { banner: GalleryBanner; cards: GalleryCard[]; scope: { branchId: number | null; source: "corporate" | "branch" } };
const emptyBanner: GalleryBanner = {
  subheading: "CAMPUS GALLERY", heading: "Moments from a vibrant school life", headingHighlight: "vibrant",
  description: "Take a look at the people, places, and moments that make our campus special.",
  buttonText: "Explore Gallery", buttonLink: "#gallery", secondaryButtonText: "Plan a Visit", secondaryButtonLink: "#campus-visit",
  imageName: "", imagePreview: "",
};
const emptyCard = (order: number): GalleryCard => ({ id: 0, title: "", category: "", imageName: "", imagePreview: "", order });

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const data = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}
function displayImage(url: string) {
  try { const parsed = new URL(url); const key = decodeURIComponent(parsed.pathname.slice(1)); if (parsed.hostname.endsWith(".amazonaws.com") && key.startsWith("cms/gallery/")) return `/api/uploads?key=${encodeURIComponent(key)}`; }
  catch { return url; }
  return url;
}

export default function GalleryPage() {
  return <Suspense fallback={<main className="main-area"/>}><GalleryContent/></Suspense>;
}

function GalleryContent() {
  const params = useSearchParams();
  const isBranch = params.get("scope") === "branch";
  const branchId = params.get("branchId");
  const apiUrl = `/api/gallery${isBranch && branchId ? `?branchId=${encodeURIComponent(branchId)}` : ""}`;
  const backHref = isBranch ? `/?scope=branch${branchId ? `&branchId=${encodeURIComponent(branchId)}` : ""}` : "/";
  const [payload, setPayload] = useState<GalleryPayload>({ banner: emptyBanner, cards: [], scope: { branchId: null, source: "corporate" } });
  const [bannerDraft, setBannerDraft] = useState<GalleryBanner>(emptyBanner);
  const [cardDraft, setCardDraft] = useState<GalleryCard | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GalleryCard | null>(null);
  const [mode, setMode] = useState<"banner" | "card" | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const presence = useAnimatedPresence(open);
  const deletePresence = useAnimatedValuePresence(deleteTarget);
  const fallback = isBranch && Boolean(branchId) && payload.scope.source === "corporate";
  const branchRequired = isBranch && !branchId;

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { const result = await request<GalleryPayload>(apiUrl, { cache: "no-store" }); setPayload(result); setBannerDraft(result.banner); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to load Gallery content."); }
    finally { setLoading(false); }
  }, [apiUrl]);
  useEffect(() => { void load(); }, [load]);

  const editBanner = () => { setMode("banner"); setBannerDraft({ ...payload.banner }); setError(""); setOpen(true); };
  const editCard = (card: GalleryCard) => { setMode("card"); setCardDraft({ ...card }); setError(""); setOpen(true); };
  const createCard = () => { setMode("card"); setCardDraft(emptyCard(payload.cards.reduce((max, card) => Math.max(max, card.order), 0) + 1)); setError(""); setOpen(true); };
  const closeEditor = () => setOpen(false);

  const customize = async () => {
    setBusy(true); setError("");
    try { const result = await request<GalleryPayload>(apiUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "createOverride" }) }); setPayload(result); setBannerDraft(result.banner); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to customize Gallery content."); }
    finally { setBusy(false); }
  };

  const saveBanner = async () => {
    setBusy(true); setError("");
    try { const result = await request<{ banner: GalleryBanner }>(apiUrl, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(bannerDraft) }); setPayload((current) => ({ ...current, banner: result.banner })); setBannerDraft(result.banner); closeEditor(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to save the Gallery banner."); }
    finally { setBusy(false); }
  };

  const saveCard = async () => {
    if (!cardDraft) return;
    setBusy(true); setError("");
    try {
      const result = await request<{ card: GalleryCard }>(apiUrl, { method: cardDraft.id ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cardDraft) });
      setPayload((current) => ({ ...current, cards: cardDraft.id ? current.cards.map((card) => card.id === result.card.id ? result.card : card) : [...current.cards, result.card].sort((a, b) => a.order - b.order) })); closeEditor();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to save the Gallery card."); }
    finally { setBusy(false); }
  };

  const removeCard = async () => {
    if (!deleteTarget) return;
    setBusy(true); setError("");
    try { await request<{ deleted: boolean }>(`${apiUrl}${apiUrl.includes("?") ? "&" : "?"}id=${deleteTarget.id}`, { method: "DELETE" }); setPayload((current) => ({ ...current, cards: current.cards.filter((card) => card.id !== deleteTarget.id) })); setDeleteTarget(null); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to delete the Gallery card."); }
    finally { setBusy(false); }
  };

  const upload = async (event: ChangeEvent<HTMLInputElement>, target: "banner" | "card") => {
    const input = event.currentTarget; const file = input.files?.[0]; if (!file) return;
    if (file.size > 5_000_000) { setError("Choose an image smaller than 5 MB."); input.value = ""; return; }
    setBusy(true); setError("");
    try {
      const form = new FormData(); form.set("image", file); form.set("folder", "gallery");
      const result = await request<{ url: string }>("/api/uploads", { method: "POST", body: form });
      if (target === "banner") setBannerDraft((current) => ({ ...current, imageName: file.name, imagePreview: result.url }));
      else setCardDraft((current) => current ? ({ ...current, imageName: file.name, imagePreview: result.url }) : current);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to upload the Gallery image."); }
    finally { setBusy(false); input.value = ""; }
  };

  return <main className="main-area about-content-page">
    <header className="topbar"><div className="breadcrumbs"><Link href={backHref}>CMS</Link><b>/</b><span>{isBranch ? "Branch" : "Corporate"}</span><b>/</b><strong>Gallery</strong></div><Link className="view-button" href={backHref}>Back to homepage</Link></header>
    <section className="page-heading"><div><p className="eyebrow">{isBranch ? "BRANCH" : "CORPORATE"} WEBSITE</p><h1>{isBranch ? "Branch Gallery content" : "Gallery content"}</h1><p className="subtitle">Manage the Gallery banner and campus photos.</p></div>{isBranch && <BranchSelector/>}</section>
    <section className="sections-card" aria-labelledby="gallery-sections-title">
      <div className="card-heading"><div><p className="eyebrow">CONTENT MANAGEMENT</p><h2 id="gallery-sections-title">Gallery sections</h2></div><button className="banner-update-button" type="button" onClick={() => void load()} disabled={loading}>Refresh</button></div>
      {error && !open && <p className="feature-editor-message is-error" role="alert" style={{ margin: "12px 0" }}>{error}</p>}
      {branchRequired && <div className="content-source-note corporate" style={{ margin: "12px 0" }}>Select a branch to manage its Gallery content.</div>}
      {isBranch && !branchRequired && <div className={`content-source-note ${fallback ? "corporate" : "branch"}`} style={{ margin: "12px 0" }}>{fallback ? "Showing corporate Gallery content. Open a section to customize it for this branch." : "Showing branch-specific Gallery content."}</div>}
      {loading ? <div className="branch-overrides-empty">Loading Gallery content...</div> : <div className="section-list">
        <article className="section-row"><div className="section-icon violet"><GalleryIcon/></div><div className="section-copy"><h3>Banner</h3><p>Gallery page introduction.</p></div><button className="edit-button" type="button" onClick={editBanner} disabled={busy || branchRequired}><EditIcon/><span>Edit</span></button></article>
      </div>}
      <div className="about-content-group-heading"><div className="group-label">Gallery photos</div><div className="about-content-group-actions"><button className="about-content-action primary" type="button" onClick={createCard} disabled={loading || branchRequired || busy}><span aria-hidden="true">+</span><span>Add photo</span></button></div></div>
      <p className="about-content-description">Add photos and assign them to a gallery category.</p>
      {loading ? null : <div className="global-standards-card-list">{payload.cards.map((card, index) => <article className="global-standards-card-row facility-row" key={card.id}><div className="facility-card-image" style={card.imagePreview ? { backgroundImage: `url("${displayImage(card.imagePreview)}")` } : undefined}>{!card.imagePreview && <GalleryIcon/>}</div><div className="global-standards-card-copy"><small>Photo {index + 1} · Order {card.order}</small><strong>{card.title}</strong><p>{card.category}</p></div><div className="banner-table-actions"><button className="banner-update-button" type="button" onClick={() => editCard(card)} disabled={busy || fallback || branchRequired}>Edit</button><button className="banner-delete-button" type="button" onClick={() => setDeleteTarget(card)} disabled={busy || fallback || branchRequired}>Delete</button></div></article>)}{!payload.cards.length && <div className="branch-overrides-empty">No gallery photos yet. Add a photo to get started.</div>}</div>}
      <div className="card-footer"><span>Gallery page content</span><Link href={backHref}>Back to homepage <span aria-hidden="true">→</span></Link></div>
    </section>
    <footer className="page-footer"><span>© 2026 Sri Chaitanya Schools</span><span>CMS <i/> {isBranch ? "Branch" : "Corporate"}</span></footer>
    {presence.mounted && mode && <div className={`banner-modal-backdrop ${presence.className}`} onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) closeEditor(); }}><section className="banner-modal" role="dialog" aria-modal="true" aria-labelledby="gallery-edit-title">
      <header className="banner-modal-header"><div><p className="banner-modal-eyebrow">GALLERY CONTENT</p><h2 id="gallery-edit-title">{mode === "banner" ? "Gallery banner" : cardDraft?.id ? "Edit gallery photo" : "Add gallery photo"}</h2><p className="banner-modal-description">{mode === "banner" ? "Update the Gallery page banner text and links." : "Add a photo and choose its category."}</p></div><button className="banner-modal-close" type="button" aria-label="Close editor" onClick={closeEditor} disabled={busy}><span aria-hidden="true">×</span></button></header>
      <div className="banner-editor-list">{fallback && <div className="content-source-note corporate"><span>Showing corporate content. Customize only this section to make local changes.</span><button className="banner-new-button" type="button" onClick={() => void customize()} disabled={busy}>{busy ? "Creating..." : "Customize this section"}</button></div>}{error && <p className="feature-editor-message is-error" role="alert">{error}</p>}
        {mode === "banner" && <fieldset disabled={busy || fallback} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}><article className="banner-editor-card"><div className="banner-form-grid">
          <label className="banner-field"><span>Badge / subheading</span><input value={bannerDraft.subheading} onChange={(event) => setBannerDraft({ ...bannerDraft, subheading: event.target.value })}/></label>
          <label className="banner-field"><span>Main heading</span><input value={bannerDraft.heading} onChange={(event) => setBannerDraft({ ...bannerDraft, heading: event.target.value })}/></label>
          <label className="banner-field"><span>Highlighted word</span><input value={bannerDraft.headingHighlight} onChange={(event) => setBannerDraft({ ...bannerDraft, headingHighlight: event.target.value })}/></label>
          <label className="banner-field banner-subtext-field"><span>Description</span><textarea rows={3} value={bannerDraft.description} onChange={(event) => setBannerDraft({ ...bannerDraft, description: event.target.value })}/></label>
          <label className="banner-field"><span>Primary button text</span><input value={bannerDraft.buttonText} onChange={(event) => setBannerDraft({ ...bannerDraft, buttonText: event.target.value })}/></label>
          <label className="banner-field"><span>Primary button link</span><input value={bannerDraft.buttonLink} onChange={(event) => setBannerDraft({ ...bannerDraft, buttonLink: event.target.value })}/></label>
          <label className="banner-field"><span>Secondary button text</span><input value={bannerDraft.secondaryButtonText} onChange={(event) => setBannerDraft({ ...bannerDraft, secondaryButtonText: event.target.value })}/></label>
          <label className="banner-field"><span>Secondary button link</span><input value={bannerDraft.secondaryButtonLink} onChange={(event) => setBannerDraft({ ...bannerDraft, secondaryButtonLink: event.target.value })}/></label>
          <label className="banner-field banner-image-field"><span>Banner image</span><div className="banner-upload-control"><div className="banner-image-preview" style={bannerDraft.imagePreview ? { backgroundImage: `url("${displayImage(bannerDraft.imagePreview)}")` } : undefined}>{!bannerDraft.imagePreview && <GalleryIcon/>}</div><span className="banner-upload-copy"><strong>{bannerDraft.imageName || "Choose Gallery image"}</strong><small>PNG, JPG or WebP · max 5 MB</small></span><span className="banner-browse-button">Browse</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => void upload(event, "banner")}/></div></label>
        </div></article></fieldset>}
        {mode === "card" && cardDraft && <fieldset disabled={busy || fallback} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}><article className="banner-editor-card"><div className="banner-form-grid">
          <label className="banner-field"><span>Photo title</span><input value={cardDraft.title} onChange={(event) => setCardDraft({ ...cardDraft, title: event.target.value })}/></label>
          <label className="banner-field"><span>Category</span><input value={cardDraft.category} placeholder="Campus Life, Labs, Sports & Events" onChange={(event) => setCardDraft({ ...cardDraft, category: event.target.value })}/></label>
          <label className="banner-field"><span>Display order</span><input type="number" min="1" value={cardDraft.order} onChange={(event) => setCardDraft({ ...cardDraft, order: Number(event.target.value) })}/></label>
          <label className="banner-field banner-image-field"><span>Gallery image</span><div className="banner-upload-control"><div className="banner-image-preview" style={cardDraft.imagePreview ? { backgroundImage: `url("${displayImage(cardDraft.imagePreview)}")` } : undefined}>{!cardDraft.imagePreview && <GalleryIcon/>}</div><span className="banner-upload-copy"><strong>{cardDraft.imageName || "Choose Gallery image"}</strong><small>PNG, JPG or WebP · max 5 MB</small></span><span className="banner-browse-button">Browse</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => void upload(event, "card")}/></div></label>
        </div></article></fieldset>}
      </div>
      <footer className="banner-modal-footer"><button className="banner-cancel-button" type="button" onClick={closeEditor} disabled={busy}>Cancel</button><button className="banner-save-button" type="button" onClick={() => void (mode === "banner" ? saveBanner() : saveCard())} disabled={busy || fallback || (mode === "card" && (!cardDraft?.title.trim() || !cardDraft.category.trim() || !cardDraft.imagePreview))}>{busy ? "Saving..." : mode === "banner" ? "Save section" : cardDraft?.id ? "Update photo" : "Add photo"}</button></footer>
    </section></div>}
    {deletePresence.mounted && deletePresence.value && <div className={`confirm-dialog-backdrop ${deletePresence.className}`} onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setDeleteTarget(null); }}><section className="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="delete-gallery-title"><div className="confirm-dialog-icon"><GalleryIcon/></div><div className="confirm-dialog-copy"><p>DELETE GALLERY PHOTO</p><h2 id="delete-gallery-title">Delete {deletePresence.value.title}?</h2><span>This removes the photo from the Gallery.</span></div><div className="confirm-dialog-actions"><button className="confirm-dialog-cancel" type="button" onClick={() => setDeleteTarget(null)} disabled={busy}>Cancel</button><button className="confirm-dialog-delete" type="button" onClick={() => void removeCard()} disabled={busy}>{busy ? "Deleting..." : "Delete photo"}</button></div></section></div>}
  </main>;
}

function GalleryIcon() { return <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>; }
function EditIcon() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m15 5 4 4M4 20l4-.8L20 7a2.1 2.1 0 0 0-3-3L5 16z"/><path d="M13 20h8"/></svg>; }
