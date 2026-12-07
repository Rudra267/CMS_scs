"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import { useSearchParams } from "next/navigation";
import { useAnimatedPresence, useAnimatedValuePresence } from "./use-animated-presence";

type Facility = {
  id: number;
  title: string;
  heading: string;
  description: string;
  imageName: string;
  imagePreview: string;
  order: number;
};

type SectionText = {
  eyebrow: string;
  heading: string;
  buttonText: string;
  buttonLink: string;
};

type ContentResponse = {
  section: SectionText;
  cards: Facility[];
  scope: { branchId: number | null; source: "corporate" | "branch" };
};

const defaultSection: SectionText = {
  eyebrow: "WORLD CLASS FACILITIES",
  heading: "Nurturing Growth Beyond Academics",
  buttonText: "Explore All Facilities",
  buttonLink: "#facilities",
};

const emptyFacility = (order: number): Facility => ({
  id: 0,
  title: "",
  heading: "",
  description: "",
  imageName: "",
  imagePreview: "",
  order,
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
    if (parsedUrl.hostname.endsWith(".amazonaws.com") && key.startsWith("cms/facilities/")) {
      return `/api/uploads?key=${encodeURIComponent(key)}`;
    }
  } catch {
    return url;
  }
  return url;
}

export default function FacilitiesEditorButton() {
  const searchParams = useSearchParams();
  const selectedBranchId = searchParams.get("scope") === "branch" ? searchParams.get("branchId") : null;
  const apiUrl = selectedBranchId
    ? `/api/facilities?branchId=${encodeURIComponent(selectedBranchId)}`
    : "/api/facilities";
  const [open, setOpen] = useState(false);
  const modalPresence = useAnimatedPresence(open);
  const [sectionText, setSectionText] = useState<SectionText>(defaultSection);
  const [sectionDraft, setSectionDraft] = useState<SectionText>(defaultSection);
  const [editingSection, setEditingSection] = useState(false);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [draft, setDraft] = useState<Facility | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Facility | null>(null);
  const deletePresence = useAnimatedValuePresence(deleteTarget);
  const [contentSource, setContentSource] = useState<"corporate" | "branch">("corporate");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const close = () => {
    setOpen(false);
    setDraft(null);
    setEditingSection(false);
    setDeleteTarget(null);
    setError("");
  };

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    requestJson<ContentResponse>(apiUrl, { signal: controller.signal })
      .then((content) => {
        setSectionText(content.section);
        setSectionDraft(content.section);
        setFacilities(content.cards);
        setContentSource(content.scope.source);
        setDraft(null);
        setEditingSection(false);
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
      if (deleteTarget) setDeleteTarget(null);
      else if (draft) setDraft(null);
      else close();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [deleteTarget, draft, open]);

  const editSection = () => {
    setSectionDraft(sectionText);
    setEditingSection(true);
    setError("");
  };

  const saveSection = async () => {
    setSaving(true);
    setError("");
    try {
      const result = await requestJson<{ section: SectionText }>(apiUrl, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "section", ...sectionDraft }),
      });
      setSectionText(result.section);
      setSectionDraft(result.section);
      setEditingSection(false);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to save the section.");
    } finally {
      setSaving(false);
    }
  };

  const startNew = () => {
    const nextOrder = facilities.reduce((largest, facility) => Math.max(largest, facility.order), 0) + 1;
    setDraft(emptyFacility(nextOrder));
    setError("");
  };

  const selectImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file || !draft) return;
    if (file.size > 5_000_000) {
      setError("Choose an image smaller than 5 MB.");
      input.value = "";
      return;
    }
    setUploading(true);
    setError("");
    try {
      const formData = new FormData();
      formData.set("image", file);
      formData.set("folder", "facilities");
      const result = await requestJson<{ url: string }>("/api/uploads", { method: "POST", body: formData });
      setDraft((current) => current ? { ...current, imageName: file.name, imagePreview: result.url } : current);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to upload the image.");
    } finally {
      setUploading(false);
      input.value = "";
    }
  };

  const saveFacility = async () => {
    if (!draft) return;
    setSaving(true);
    setError("");
    try {
      const isNew = draft.id === 0;
      const result = await requestJson<{ card: Facility }>(apiUrl, {
        method: isNew ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isNew ? draft : { kind: "card", ...draft }),
      });
      setFacilities((current) => {
        const next = isNew ? [...current, result.card] : current.map((item) => item.id === result.card.id ? result.card : item);
        return next.sort((left, right) => left.order - right.order || left.id - right.id);
      });
      setDraft(null);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to save the facility.");
    } finally {
      setSaving(false);
    }
  };

  const deleteFacility = async (facility: Facility) => {
    setSaving(true);
    setError("");
    try {
      await requestJson<{ deleted: boolean }>(`${apiUrl}${apiUrl.includes("?") ? "&" : "?"}id=${facility.id}`, { method: "DELETE" });
      setFacilities((current) => current.filter((item) => item.id !== facility.id));
      setDeleteTarget(null);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to delete the facility.");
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
      setSectionText(content.section);
      setSectionDraft(content.section);
      setFacilities(content.cards);
      setContentSource(content.scope.source);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to create branch content.");
    } finally {
      setSaving(false);
    }
  };

  const fallbackLocked = Boolean(selectedBranchId) && contentSource === "corporate";

  return <>
    <button className="edit-button" type="button" onClick={() => { setLoading(true); setError(""); setOpen(true); }}><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m15 5 4 4M4 20l4-.8L20 7a2.1 2.1 0 0 0-3-3L5 16z"/><path d="M13 20h8"/></svg><span>Edit</span></button>
    {modalPresence.mounted && <div className={`banner-modal-backdrop ${modalPresence.className}`} onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}><section className="banner-modal" role="dialog" aria-modal="true" aria-labelledby="facilities-modal-title">
      <header className="banner-modal-header"><div><p className="banner-modal-eyebrow">HOMEPAGE CONTENT</p><h2 id="facilities-modal-title">Facilities</h2><p className="banner-modal-description">Manage the section text, images, and facility cards shown on the homepage.</p></div><button className="banner-modal-close" type="button" aria-label="Close editor" onClick={close}>×</button></header>

      {deletePresence.mounted && deletePresence.value && <div className={`confirm-dialog-backdrop ${deletePresence.className}`} onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setDeleteTarget(null); }}>
        <section className="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="delete-facility-title" aria-describedby="delete-facility-description">
          <div className="confirm-dialog-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 11v5m4-5v5"/></svg></div>
          <div className="confirm-dialog-copy"><p>DELETE FACILITY</p><h2 id="delete-facility-title">Delete “{deletePresence.value.title}”?</h2><span id="delete-facility-description">{selectedBranchId ? "This facility will be removed only from the selected branch." : "This corporate facility and all linked branch copies will be permanently removed."}</span></div>
          <div className="confirm-dialog-actions"><button type="button" className="confirm-dialog-cancel" onClick={() => setDeleteTarget(null)} disabled={saving}>Cancel</button><button type="button" className="confirm-dialog-delete" onClick={() => deleteFacility(deletePresence.value!)} disabled={saving}>{saving ? "Deleting…" : "Delete facility"}</button></div>
        </section>
      </div>}

      {error && <p className="feature-editor-message is-error" role="alert">{error}</p>}

      <div className="banner-editor-list global-standards-editor">
        <div className="banner-modal-toolbar global-standards-toolbar"><span className="scope-toolbar-copy">{loading ? "Loading facilities…" : `${facilities.length} facilities`}{selectedBranchId && <b className={`content-source-badge ${contentSource}`}>{contentSource === "branch" ? " Branch override" : " Corporate fallback"}</b>}</span><div className="banner-table-actions">{fallbackLocked ? <button type="button" className="banner-new-button" onClick={createBranchOverride} disabled={loading || saving}>{saving ? "Creating…" : "Customize this section"}</button> : <><button className="banner-update-button" type="button" onClick={editSection} disabled={loading || saving}>Edit section text</button><button className="banner-new-button" type="button" onClick={startNew} disabled={loading || saving}><span aria-hidden="true">+</span> New facility</button></>}</div></div>

        {editingSection && <article className="banner-editor-card"><div className="banner-form-grid">
          <label className="banner-field"><span>Sub heading</span><input value={sectionDraft.eyebrow} onChange={(event) => setSectionDraft((current) => ({ ...current, eyebrow: event.target.value }))}/></label>
          <label className="banner-field"><span>Main heading</span><input value={sectionDraft.heading} onChange={(event) => setSectionDraft((current) => ({ ...current, heading: event.target.value }))}/></label>
          <label className="banner-field"><span>Button text</span><input value={sectionDraft.buttonText} onChange={(event) => setSectionDraft((current) => ({ ...current, buttonText: event.target.value }))}/></label>
          <label className="banner-field"><span>Button link</span><input value={sectionDraft.buttonLink} onChange={(event) => setSectionDraft((current) => ({ ...current, buttonLink: event.target.value }))}/></label>
        </div><div className="global-standards-draft-actions"><button className="banner-cancel-button" type="button" onClick={() => setEditingSection(false)} disabled={saving}>Cancel</button><button className="banner-save-button" type="button" onClick={saveSection} disabled={saving}>{saving ? "Saving…" : "Save section text"}</button></div></article>}

        {draft && <article className="banner-editor-card"><div className="banner-form-grid">
          <label className="banner-field"><span>Facility title</span><input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })}/></label>
          <label className="banner-field"><span>Order</span><input type="number" min="1" value={draft.order} onChange={(event) => setDraft({ ...draft, order: Number(event.target.value) })}/></label>
          <label className="banner-field banner-subtext-field"><span>Heading</span><input value={draft.heading} onChange={(event) => setDraft({ ...draft, heading: event.target.value })}/></label>
          <label className="banner-field banner-subtext-field"><span>Facility description</span><textarea rows={3} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })}/></label>
          <label className="banner-field banner-image-field"><span>Background image</span><div className="banner-upload-control"><div className="banner-image-preview" style={draft.imagePreview ? { backgroundImage: `url("${displayImageUrl(draft.imagePreview)}")` } : undefined}>{!draft.imagePreview && <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>}</div><span className="banner-upload-copy"><strong>{uploading ? "Uploading to S3…" : draft.imageName || "Choose facility image"}</strong><small>{draft.imagePreview ? "S3 URL ready to save" : "PNG, JPG or WebP · max 5 MB"}</small></span><span className="banner-browse-button">{uploading ? "Uploading" : "Browse"}</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={selectImage} disabled={uploading}/></div></label>
        </div><div className="global-standards-draft-actions"><button className="banner-cancel-button" type="button" onClick={() => setDraft(null)} disabled={saving || uploading}>Cancel</button><button className="banner-save-button" type="button" onClick={saveFacility} disabled={saving || uploading}>{uploading ? "Uploading image…" : saving ? "Saving…" : draft.id === 0 ? "Create facility" : "Update facility"}</button></div></article>}

        <div className="global-standards-card-list">{facilities.map((facility, index) => <article className="global-standards-card-row facility-row" key={facility.id}><div className="facility-card-image" style={facility.imagePreview ? { backgroundImage: `url("${displayImageUrl(facility.imagePreview)}")` } : undefined}></div><div className="global-standards-card-copy"><small>Facility {index + 1} · Order {facility.order}</small><strong>{facility.title}</strong><p>{facility.heading}</p><p>{facility.description}</p></div><div className="banner-table-actions"><button className="banner-update-button" type="button" onClick={() => { setDraft({ ...facility }); setError(""); }} disabled={saving || fallbackLocked}>Update</button><button className="banner-delete-button" type="button" onClick={() => setDeleteTarget(facility)} disabled={saving || fallbackLocked}>Delete</button></div></article>)}</div>
      </div>
      <footer className="banner-modal-footer"><button type="button" className="banner-cancel-button" onClick={close}>Close</button></footer>
    </section></div>}
  </>;
}


