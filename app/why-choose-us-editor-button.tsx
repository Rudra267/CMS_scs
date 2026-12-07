"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import { useSearchParams } from "next/navigation";
import { useAnimatedPresence, useAnimatedValuePresence } from "./use-animated-presence";

type Feature = {
  id: number;
  title: string;
  description: string;
  order: number;
  color: string;
  imageName: string;
  imagePreview: string;
};

type SectionText = { eyebrow: string; heading: string };
type ContentResponse = { section: SectionText; cards: Feature[]; scope: { branchId: number | null; source: "corporate" | "branch" } };

const emptyFeature = (order: number): Feature => ({
  id: 0,
  title: "",
  description: "",
  order,
  color: "#1F55F5",
  imageName: "",
  imagePreview: "",
});

async function requestJson<T>(url: string, init?: RequestInit) {
  const response = await fetch(url, init);
  const payload = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || "Request failed.");
  return payload;
}

function displayImageUrl(url: string) {
  if (!url) return "";

  try {
    const parsedUrl = new URL(url);
    const key = decodeURIComponent(parsedUrl.pathname.slice(1));
    if (parsedUrl.hostname.endsWith(".amazonaws.com") && key.startsWith("cms/why-choose-us/")) {
      return `/api/uploads?key=${encodeURIComponent(key)}`;
    }
  } catch {
    return url;
  }

  return url;
}

function Preview({ feature }: { feature: Feature }) {
  const imageUrl = displayImageUrl(feature.imagePreview);
  const backgroundImage = feature.imagePreview
    ? `linear-gradient(135deg, ${feature.color}e8, ${feature.color}88), url("${imageUrl}")`
    : undefined;

  return <div className="feature-preview" style={{ backgroundColor: feature.color, backgroundImage }}><span>{feature.title || "Feature card"}</span></div>;
}

export default function WhyChooseUsEditorButton() {
  const searchParams = useSearchParams();
  const selectedBranchId = searchParams.get("scope") === "branch" ? searchParams.get("branchId") : null;
  const apiUrl = selectedBranchId ? `/api/why-choose-us?branchId=${encodeURIComponent(selectedBranchId)}` : "/api/why-choose-us";
  const [open, setOpen] = useState(false);
  const modalPresence = useAnimatedPresence(open);
  const [view, setView] = useState<"list" | "edit">("list");
  const [features, setFeatures] = useState<Feature[]>([]);
  const [sectionText, setSectionText] = useState<SectionText>({ eyebrow: "WHY PARENTS", heading: "CHOOSE US" });
  const [sectionTextDraft, setSectionTextDraft] = useState<SectionText>(sectionText);
  const [editingSectionText, setEditingSectionText] = useState(false);
  const [draft, setDraft] = useState<Feature | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Feature | null>(null);
  const deletePresence = useAnimatedValuePresence(deleteTarget);
  const [contentSource, setContentSource] = useState<"corporate" | "branch">("corporate");

  const close = () => {
    setOpen(false);
    setView("list");
    setDraft(null);
    setEditingSectionText(false);
    setDeleteTarget(null);
    setError("");
  };

  useEffect(() => {
    if (!open) return;

    const controller = new AbortController();

    requestJson<ContentResponse>(apiUrl, { signal: controller.signal })
      .then((content) => {
        setFeatures(content.cards);
        setSectionText(content.section);
        setSectionTextDraft(content.section);
        setContentSource(content.scope.source);
      })
      .catch((requestError: unknown) => {
        if (requestError instanceof Error && requestError.name !== "AbortError") setError(requestError.message);
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [apiUrl, open]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (deleteTarget) {
        setDeleteTarget(null);
        return;
      }
      if (view === "edit") {
        setView("list");
        setDraft(null);
      } else {
        setOpen(false);
        setEditingSectionText(false);
        setError("");
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [deleteTarget, open, view]);

  const startUpdate = (feature: Feature) => {
    setDraft({ ...feature });
    setIsNew(false);
    setError("");
    setView("edit");
  };

  const startNew = () => {
    const nextOrder = features.reduce((largest, feature) => Math.max(largest, feature.order), 0) + 1;
    setDraft(emptyFeature(nextOrder));
    setIsNew(true);
    setError("");
    setView("edit");
  };

  const startSectionTextEdit = () => {
    setSectionTextDraft(sectionText);
    setEditingSectionText(true);
    setError("");
  };

  const saveSectionText = async () => {
    setSaving(true);
    setError("");
    try {
      const result = await requestJson<{ section: SectionText }>(apiUrl, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "section", ...sectionTextDraft }),
      });
      setSectionText(result.section);
      setSectionTextDraft(result.section);
      setEditingSectionText(false);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to save section text.");
    } finally {
      setSaving(false);
    }
  };

  const updateDraft = (updates: Partial<Feature>) => setDraft((current) => current ? { ...current, ...updates } : current);

  const selectImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 5_000_000) {
      setError("Choose an image smaller than 5 MB.");
      return;
    }

    setUploading(true);
    setError("");
    try {
      const formData = new FormData();
      formData.set("image", file);
      const result = await requestJson<{ url: string }>("/api/uploads", {
        method: "POST",
        body: formData,
      });
      updateDraft({ imageName: file.name, imagePreview: result.url });
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to upload the image.");
    } finally {
      setUploading(false);
      input.value = "";
    }
  };

  const saveDraft = async () => {
    if (!draft) return;
    setSaving(true);
    setError("");
    try {
      const result = await requestJson<{ card: Feature }>(apiUrl, {
        method: isNew ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isNew ? draft : { kind: "card", ...draft }),
      });

      setFeatures((current) => {
        const next = isNew ? [...current, result.card] : current.map((feature) => feature.id === result.card.id ? result.card : feature);
        return next.sort((left, right) => left.order - right.order || left.id - right.id);
      });
      setDraft(null);
      setView("list");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to save feature card.");
    } finally {
      setSaving(false);
    }
  };

  const deleteFeature = async (feature: Feature) => {
    setSaving(true);
    setError("");
    try {
      await requestJson<{ deleted: boolean }>(`${apiUrl}${apiUrl.includes("?") ? "&" : "?"}id=${feature.id}`, { method: "DELETE" });
      setFeatures((current) => current.filter((item) => item.id !== feature.id));
      setDeleteTarget(null);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to delete feature card.");
    } finally {
      setSaving(false);
    }
  };

  const createBranchOverride = async () => {
    setSaving(true);
    setError("");
    try {
      const content = await requestJson<ContentResponse>(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "createOverride" }),
      });
      setFeatures(content.cards);
      setSectionText(content.section);
      setSectionTextDraft(content.section);
      setContentSource(content.scope.source);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to create branch content.");
    } finally {
      setSaving(false);
    }
  };

  return <>
    <button className="edit-button" type="button" onClick={() => { setView("list"); setLoading(true); setError(""); setOpen(true); }}><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m15 5 4 4M4 20l4-.8L20 7a2.1 2.1 0 0 0-3-3L5 16z"/><path d="M13 20h8"/></svg><span>Edit</span></button>
    {modalPresence.mounted && <div className={`banner-modal-backdrop ${modalPresence.className}`} onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}><section className="banner-modal" role="dialog" aria-modal="true" aria-labelledby="why-choose-us-modal-title">
      <header className="banner-modal-header">
        {view === "list" ? <div><p className="banner-modal-eyebrow">HOMEPAGE CONTENT</p><h2 id="why-choose-us-modal-title">Why parents choose us</h2><p className="banner-modal-description">Manage the section heading and feature cards displayed on the homepage.</p></div> : <div><button type="button" className="banner-back-button" onClick={() => setView("list")}>‹ &nbsp; All feature cards</button><h2 id="why-choose-us-modal-title">{isNew ? "Create feature card" : "Update feature card"}</h2><p className="banner-modal-description">Update the card text, order, image, and background color.</p></div>}
        <button className="banner-modal-close" type="button" aria-label="Close feature card editor" onClick={close}>×</button>
      </header>

      {deletePresence.mounted && deletePresence.value && <div className={`confirm-dialog-backdrop ${deletePresence.className}`} onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setDeleteTarget(null); }}>
        <section className="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="delete-feature-title" aria-describedby="delete-feature-description">
          <div className="confirm-dialog-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 11v5m4-5v5"/></svg></div>
          <div className="confirm-dialog-copy"><p>DELETE FEATURE CARD</p><h2 id="delete-feature-title">Delete “{deletePresence.value.title}”?</h2><span id="delete-feature-description">{selectedBranchId ? "This card will be removed only from the selected branch." : "This corporate card and all of its linked branch copies will be permanently removed."}</span></div>
          <div className="confirm-dialog-actions"><button type="button" className="confirm-dialog-cancel" onClick={() => setDeleteTarget(null)} disabled={saving}>Cancel</button><button type="button" className="confirm-dialog-delete" onClick={() => deleteFeature(deletePresence.value!)} disabled={saving}>{saving ? "Deleting…" : "Delete card"}</button></div>
        </section>
      </div>}

      {error && <p className="feature-editor-message is-error" role="alert">{error}</p>}

      {view === "list" ? <>
        <div className="banner-modal-toolbar"><span className="scope-toolbar-copy">{loading ? "Loading feature cards…" : `${features.length} feature cards`}{selectedBranchId && <b className={`content-source-badge ${contentSource}`}>{contentSource === "branch" ? " Branch override" : " Corporate fallback"}</b>}</span><div className="banner-table-actions">{selectedBranchId && contentSource === "corporate" ? <button type="button" className="banner-new-button" onClick={createBranchOverride} disabled={loading || saving}>{saving ? "Creating…" : "Customize this section"}</button> : <><button type="button" className="banner-update-button" onClick={startSectionTextEdit} disabled={loading || saving}>Edit section text</button><button type="button" className="banner-new-button" onClick={startNew} disabled={loading || saving}><span aria-hidden="true">+</span> New card</button></>}</div></div>

        {editingSectionText && <article className="banner-editor-card feature-section-text-form"><div className="banner-form-grid">
          <label className="banner-field"><span>Sub heading</span><input value={sectionTextDraft.eyebrow} onChange={(event) => setSectionTextDraft((current) => ({ ...current, eyebrow: event.target.value }))} placeholder="WHY PARENTS" /></label>
          <label className="banner-field"><span>Main heading</span><input value={sectionTextDraft.heading} onChange={(event) => setSectionTextDraft((current) => ({ ...current, heading: event.target.value }))} placeholder="CHOOSE US" /></label>
        </div><div className="global-standards-draft-actions"><button type="button" className="banner-cancel-button" onClick={() => setEditingSectionText(false)} disabled={saving}>Cancel</button><button type="button" className="banner-save-button" onClick={saveSectionText} disabled={saving}>{saving ? "Saving…" : "Save section text"}</button></div></article>}

        <div className="banner-table-wrap"><table className="banner-table feature-table"><thead><tr><th>#</th><th>Background image</th><th>Title</th><th>Description</th><th>Color</th><th>Order</th><th>Actions</th></tr></thead><tbody>{features.map((feature, index) => <tr key={feature.id}>
          <td>{index + 1}</td>
          <td><div className="feature-background-image" style={feature.imagePreview ? { backgroundImage: `url("${displayImageUrl(feature.imagePreview)}")` } : undefined}>{!feature.imagePreview && <span>No image</span>}</div></td>
          <td>{feature.title}</td>
          <td className="feature-description-cell">{feature.description || "(not set)"}</td>
          <td><span className="feature-color-chip" style={{ backgroundColor: feature.color }}/><code>{feature.color}</code></td>
          <td>{feature.order}</td>
          <td><div className="banner-table-actions"><button type="button" className="banner-update-button" onClick={() => startUpdate(feature)} disabled={saving || (Boolean(selectedBranchId) && contentSource === "corporate")}>Update</button><button type="button" className="banner-delete-button" onClick={(event) => { event.stopPropagation(); setDeleteTarget(feature); }} disabled={saving || (Boolean(selectedBranchId) && contentSource === "corporate")}>Delete</button></div></td>
        </tr>)}</tbody></table></div>
        <footer className="banner-modal-footer"><button type="button" className="banner-cancel-button" onClick={close}>Close</button></footer>
      </> : draft && <>
        <div className="banner-editor-list"><article className="banner-editor-card"><div className="banner-editor-card-heading"><div><span className="banner-order-badge">{String(draft.order).padStart(2, "0")}</span><strong>{draft.title || "Feature card details"}</strong></div></div><div className="feature-edit-layout"><Preview feature={draft}/><div className="banner-form-grid">
          <label className="banner-field"><span>Card title</span><input value={draft.title} onChange={(event) => updateDraft({ title: event.target.value })} placeholder="e.g. Academic Excellence" /></label>
          <label className="banner-field"><span>Order</span><input type="number" min="1" value={draft.order} onChange={(event) => updateDraft({ order: Number(event.target.value) })} /></label>
          <label className="banner-field banner-subtext-field"><span>Description</span><textarea value={draft.description} onChange={(event) => updateDraft({ description: event.target.value })} placeholder="Add supporting text" rows={3} /></label>
          <label className="banner-field banner-image-field"><span>Background image</span><div className="banner-upload-control"><div className="banner-image-preview" style={draft.imagePreview ? { backgroundImage: `url("${displayImageUrl(draft.imagePreview)}")` } : undefined}>{!draft.imagePreview && <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>}</div><span className="banner-upload-copy"><strong>{uploading ? "Uploading to S3…" : draft.imageName || "Choose background image"}</strong><small>{draft.imagePreview ? "S3 URL ready to save" : "PNG, JPG or WebP · max 5 MB"}</small></span><span className="banner-browse-button">{uploading ? "Uploading" : "Browse"}</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={selectImage} disabled={uploading}/></div></label>
          <label className="banner-field feature-color-field"><span>Card color</span><span className="feature-color-input"><input type="color" value={draft.color} onChange={(event) => updateDraft({ color: event.target.value.toUpperCase() })}/><input value={draft.color} onChange={(event) => updateDraft({ color: event.target.value.toUpperCase() })} pattern="#[0-9A-Fa-f]{6}" /></span></label>
        </div></div></article></div>
        <footer className="banner-modal-footer"><button type="button" className="banner-cancel-button" onClick={() => setView("list")} disabled={saving || uploading}>Cancel</button><button type="button" className="banner-save-button" onClick={saveDraft} disabled={saving || uploading}>{uploading ? "Uploading image…" : saving ? "Saving…" : isNew ? "Create card" : "Update card"}</button></footer>
      </>}
    </section></div>}
  </>;
}
