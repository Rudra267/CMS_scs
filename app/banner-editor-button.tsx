"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import { useSearchParams } from "next/navigation";
import { useAnimatedPresence } from "./use-animated-presence";

type BannerLink = { label: string; url: string; icon: string; color: string };
type Banner = { id: number; imageName: string; imagePreview: string; eyebrow: string; heading: string; subText: string; buttonText: string; buttonLink: string; cmsPage: string; order: number; active: boolean; branchName: string; quickLinks: BannerLink[] };
const defaultLinks: BannerLink[] = [
  { label: "Academics", url: "#academics", icon: "book", color: "#56B4FF" },
  { label: "Innovation & Labs", url: "#innovation-labs", icon: "flask", color: "#B98AFF" },
  { label: "Sports", url: "#sports", icon: "sports", color: "#FFB84D" },
  { label: "Co-curriculars", url: "#co-curriculars", icon: "shield", color: "#54E3C1" },
  { label: "Campus Life", url: "#campus-life", icon: "building", color: "#FF729E" },
];
const emptyBanner = (order: number): Banner => ({ id: 0, imageName: "", imagePreview: "", eyebrow: "", heading: "", subText: "", buttonText: "", buttonLink: "", cmsPage: "HOME", order, active: true, branchName: "", quickLinks: defaultLinks.map((link) => ({ ...link })) });
function displayImageUrl(url: string) { try { const parsed = new URL(url); const key = decodeURIComponent(parsed.pathname.slice(1)); if (parsed.hostname.endsWith(".amazonaws.com") && key.startsWith("cms/banners/")) return `/api/uploads?key=${encodeURIComponent(key)}`; } catch { return url; } return url; }

export default function BannerEditorButton() {
  const searchParams = useSearchParams();
  const branchId = searchParams.get("scope") === "branch" ? searchParams.get("branchId") : null;
  const apiUrl = `/api/banners${branchId ? `?branchId=${encodeURIComponent(branchId)}` : ""}`;
  const [open, setOpen] = useState(false);
  const modalPresence = useAnimatedPresence(open);
  const [view, setView] = useState<"list" | "edit">("list");
  const [banners, setBanners] = useState<Banner[]>([]);
  const [draft, setDraft] = useState<Banner | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [source, setSource] = useState<"corporate" | "branch">("corporate");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fallbackLocked = Boolean(branchId && source === "corporate");

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true); setError("");
    fetch(apiUrl).then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.error || "Unable to load banners."); return data; })
      .then((data) => { if (!active) return; setBanners(data.banners); setSource(data.scope.source); })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Unable to load banners."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [open, apiUrl]);

  const startUpdate = (banner: Banner) => { setDraft({ ...banner, quickLinks: (banner.quickLinks ?? []).map((link) => ({ ...link })) }); setIsNew(false); setView("edit"); };
  const startNew = () => { setDraft(emptyBanner(banners.length + 1)); setIsNew(true); setView("edit"); };
  const updateDraft = (updates: Partial<Banner>) => setDraft((current) => current ? { ...current, ...updates } : current);
  const updateLink = (index: number, updates: Partial<BannerLink>) => setDraft((current) => current ? { ...current, quickLinks: current.quickLinks.map((link, i) => i === index ? { ...link, ...updates } : link) } : current);
  const selectImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]; if (!file) return;
    setBusy(true); setError("");
    try { const form = new FormData(); form.set("image", file); form.set("folder", "banners"); const response = await fetch("/api/uploads", { method: "POST", body: form }); const data = await response.json(); if (!response.ok) throw new Error(data.error); updateDraft({ imageName: file.name, imagePreview: data.url }); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to upload the banner image."); }
    finally { setBusy(false); }
  };
  const saveDraft = async () => {
    if (!draft) return; setBusy(true); setError("");
    try { const response = await fetch(apiUrl, { method: isNew ? "POST" : "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft) }); const data = await response.json(); if (!response.ok) throw new Error(data.error || "Unable to save the banner."); setBanners(data.banners); setView("list"); setDraft(null); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to save the banner."); }
    finally { setBusy(false); }
  };
  const deleteBanner = async (id: number) => { setBusy(true); setError(""); try { const response = await fetch(`${apiUrl}${apiUrl.includes("?") ? "&" : "?"}id=${id}`, { method: "DELETE" }); const data = await response.json(); if (!response.ok) throw new Error(data.error); setBanners((current) => current.filter((banner) => banner.id !== id)); } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to delete the banner."); } finally { setBusy(false); } };
  const customizeBranch = async () => { setBusy(true); setError(""); try { const response = await fetch(apiUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "createOverride" }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error); setBanners(data.banners); setSource("branch"); } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to customize this branch."); } finally { setBusy(false); } };
  const closeModal = () => { setOpen(false); setView("list"); setDraft(null); };

  return <>
    <button className="edit-button" type="button" onClick={() => { setView("list"); setOpen(true); }}><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m15 5 4 4M4 20l4-.8L20 7a2.1 2.1 0 0 0-3-3L5 16z"/><path d="M13 20h8"/></svg><span>Edit</span></button>
    {modalPresence.mounted && <div className={`banner-modal-backdrop ${modalPresence.className}`} onMouseDown={(event) => { if (event.target === event.currentTarget) closeModal(); }}><section className="banner-modal" role="dialog" aria-modal="true" aria-labelledby="banner-modal-title">
      <header className="banner-modal-header"><div>{view === "list" ? <><p className="banner-modal-eyebrow">HOMEPAGE CONTENT</p><h2 id="banner-modal-title">Manage banners</h2><p className="banner-modal-description">Manage the homepage hero, background image, and navigation links.</p></> : <><button type="button" className="banner-back-button" onClick={() => setView("list")}>Back to banners</button><h2 id="banner-modal-title">{isNew ? "Create banner" : "Update banner"}</h2><p className="banner-modal-description">Edit the hero content, image, and navigation links.</p></>}</div><button className="banner-modal-close" type="button" aria-label="Close banner editor" onClick={closeModal}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></header>
      {error && <p className="feature-editor-message is-error" role="alert" style={{ margin: "12px 22px 0" }}>{error}</p>}
      {view === "list" ? <>
        {branchId && <p className={`content-source-note ${source}`} style={{ margin: "12px 22px 0" }}>{source === "branch" ? "Editing this branch's homepage banners." : "Showing corporate banners. Customize this branch to make local changes."}</p>}
        <div className="banner-modal-toolbar"><span>{loading ? "Loading banners..." : `${banners.length} ${banners.length === 1 ? "banner" : "banners"}`}{branchId && <b className={`content-source-badge ${source}`}>{source === "branch" ? "Branch override" : "Corporate fallback"}</b>}</span><div className="banner-table-actions">{fallbackLocked ? <button type="button" className="banner-new-button" onClick={customizeBranch} disabled={busy || loading}>{busy ? "Creating..." : "Customize this section"}</button> : <button type="button" className="banner-new-button" onClick={startNew} disabled={busy || loading}><span aria-hidden="true">+</span> New banner</button>}</div></div>
        <div className="banner-table-wrap">{banners.length ? <table className="banner-table"><thead><tr><th>#</th><th>Scope</th><th>CMS page</th><th>Banner</th><th>Order</th><th>Status</th><th>Actions</th></tr></thead><tbody>{banners.map((banner,index)=><tr key={banner.id}><td>{index+1}</td><td>{banner.branchName||"Corporate"}</td><td>{banner.cmsPage||"-"}</td><td><div className="banner-table-image" style={banner.imagePreview?{backgroundImage:`url("${displayImageUrl(banner.imagePreview)}")`}:undefined}>{!banner.imagePreview&&<span>Image</span>}</div><span className="banner-table-heading">{banner.heading||"Untitled banner"}</span></td><td>{banner.order}</td><td><span className={`banner-table-status ${banner.active?"is-active":"is-inactive"}`}><i/>{banner.active?"Active":"Inactive"}</span></td><td><div className="banner-table-actions"><button type="button" className="banner-update-button" disabled={fallbackLocked||busy} onClick={()=>startUpdate(banner)}>Update</button><button type="button" className="banner-delete-button" disabled={fallbackLocked||busy} onClick={()=>deleteBanner(banner.id)}>Delete</button></div></td></tr>)}</tbody></table>:<div className="banner-empty-state"><strong>{loading?"Loading banners...":"No banners yet"}</strong><span>{loading?"":"Create a banner to add a slide to the homepage."}</span></div>}</div>
        <footer className="banner-modal-footer"><button type="button" className="banner-cancel-button" onClick={closeModal}>Close</button></footer>
      </> : draft && <>
        <div className="banner-editor-list"><article className="banner-editor-card"><div className="banner-editor-card-heading"><div><span className="banner-order-badge">{String(draft.order).padStart(2,"0")}</span><strong>{draft.heading||"New banner details"}</strong></div><button type="button" className={`banner-status ${draft.active?"is-active":"is-inactive"}`} onClick={()=>updateDraft({active:!draft.active})}><i/>{draft.active?"Active":"Inactive"}</button></div>
          <div className="banner-form-grid">
            <label className="banner-field banner-image-field"><span>Background image</span><div className="banner-upload-control"><div className="banner-image-preview" style={draft.imagePreview?{backgroundImage:`url("${displayImageUrl(draft.imagePreview)}")`}:undefined}>{!draft.imagePreview&&<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>}</div><span className="banner-upload-copy"><strong>{draft.imageName||"Choose banner image"}</strong><small>PNG, JPG or WebP | max 5 MB</small></span><span className="banner-browse-button">{busy?"Uploading":"Browse"}</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={selectImage} disabled={busy}/></div></label>
            <label className="banner-field"><span>Eyebrow text</span><input value={draft.eyebrow} onChange={(event)=>updateDraft({eyebrow:event.target.value})} placeholder="e.g. STUDENT LIFE"/></label>
            <label className="banner-field"><span>Heading text</span><input value={draft.heading} onChange={(event)=>updateDraft({heading:event.target.value})} placeholder="Learn, grow and belong"/></label>
            <label className="banner-field banner-subtext-field"><span>Description</span><textarea value={draft.subText} onChange={(event)=>updateDraft({subText:event.target.value})} rows={2}/></label>
            <label className="banner-field"><span>Button text (optional)</span><input value={draft.buttonText} onChange={(event)=>updateDraft({buttonText:event.target.value})} placeholder="Explore Campus"/></label>
            <label className="banner-field"><span>Button link (optional)</span><input value={draft.buttonLink} onChange={(event)=>updateDraft({buttonLink:event.target.value})} placeholder="#campus"/></label>
            <label className="banner-field"><span>CMS page</span><input value={draft.cmsPage} onChange={(event)=>updateDraft({cmsPage:event.target.value})} placeholder="HOME"/></label>
            <label className="banner-field"><span>Banner order</span><input type="number" min="1" value={draft.order} onChange={(event)=>updateDraft({order:Number(event.target.value)})}/></label>
          </div>
          <div className="about-banner-links-field"><div className="about-banner-links-heading"><strong>Hero navigation links</strong><button type="button" className="about-content-action" onClick={()=>updateDraft({quickLinks:[...draft.quickLinks,{label:"",url:"",icon:"book",color:"#56B4FF"}]})} disabled={draft.quickLinks.length>=12}>+ Add link</button></div>{draft.quickLinks.map((link,index)=><div className="banner-quick-links-row" key={`quick-link-${index}`}><label className="banner-field"><span>Label</span><input value={link.label} onChange={(event)=>updateLink(index,{label:event.target.value})}/></label><label className="banner-field"><span>URL</span><input value={link.url} onChange={(event)=>updateLink(index,{url:event.target.value})}/></label><label className="banner-field"><span>Color</span><input type="color" value={link.color} onChange={(event)=>updateLink(index,{color:event.target.value})}/></label><button type="button" className="about-banner-link-remove" aria-label={`Remove ${link.label||"navigation link"}`} onClick={()=>updateDraft({quickLinks:draft.quickLinks.filter((_,i)=>i!==index)})}>x</button></div>)}</div>
        </article></div>
        <footer className="banner-modal-footer"><button type="button" className="banner-cancel-button" onClick={()=>{setView("list");setDraft(null);}} disabled={busy}>Cancel</button><button type="button" className="banner-save-button" onClick={saveDraft} disabled={busy}>{busy?"Saving...":isNew?"Create banner":"Update banner"}</button></footer>
      </>}
    </section></div>}
  </>;
}
