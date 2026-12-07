"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAnimatedPresence, useAnimatedValuePresence } from "./use-animated-presence";

type StandardCard = {
  id: number;
  title: string;
  description: string;
  order: number;
};

type SectionText = {
  subheading: string;
  heading: string;
  description: string;
};

type ContentResponse = {
  section: SectionText;
  cards: StandardCard[];
  scope: { branchId: number | null; source: "corporate" | "branch" };
};

const emptyCard = (order: number): StandardCard => ({ id: 0, title: "", description: "", order });

async function requestJson<T>(url: string, init?: RequestInit) {
  const response = await fetch(url, init);
  const payload = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || "Request failed.");
  return payload;
}

export default function GlobalStandardsEditorButton() {
  const searchParams = useSearchParams();
  const selectedBranchId = searchParams.get("scope") === "branch" ? searchParams.get("branchId") : null;
  const apiUrl = selectedBranchId
    ? `/api/global-standards?branchId=${encodeURIComponent(selectedBranchId)}`
    : "/api/global-standards";
  const [open, setOpen] = useState(false);
  const modalPresence = useAnimatedPresence(open);
  const [sectionText, setSectionText] = useState<SectionText>({ subheading: "WORLD CLASS", heading: "Global Standards of", description: "" });
  const [sectionTextDraft, setSectionTextDraft] = useState<SectionText>(sectionText);
  const [cards, setCards] = useState<StandardCard[]>([]);
  const [draft, setDraft] = useState<StandardCard | null>(null);
  const [editingSectionText, setEditingSectionText] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<StandardCard | null>(null);
  const deletePresence = useAnimatedValuePresence(deleteTarget);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [contentSource, setContentSource] = useState<"corporate" | "branch">("corporate");

  const close = () => {
    setOpen(false);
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
        setSectionText(content.section);
        setSectionTextDraft(content.section);
        setCards(content.cards);
        setContentSource(content.scope.source);
        setDraft(null);
        setEditingSectionText(false);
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

  const editSectionText = () => {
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

  const startNewCard = () => {
    const nextOrder = cards.reduce((largest, card) => Math.max(largest, card.order), 0) + 1;
    setDraft(emptyCard(nextOrder));
    setError("");
  };

  const saveCard = async () => {
    if (!draft) return;
    setSaving(true);
    setError("");
    try {
      const isNew = draft.id === 0;
      const result = await requestJson<{ card: StandardCard }>(apiUrl, {
        method: isNew ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isNew ? draft : { kind: "card", ...draft }),
      });
      setCards((current) => {
        const next = isNew ? [...current, result.card] : current.map((card) => card.id === result.card.id ? result.card : card);
        return next.sort((left, right) => left.order - right.order || left.id - right.id);
      });
      setDraft(null);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to save content card.");
    } finally {
      setSaving(false);
    }
  };

  const deleteCard = async (card: StandardCard) => {
    setSaving(true);
    setError("");
    try {
      await requestJson<{ deleted: boolean }>(`${apiUrl}${apiUrl.includes("?") ? "&" : "?"}id=${card.id}`, { method: "DELETE" });
      setCards((current) => current.filter((item) => item.id !== card.id));
      setDeleteTarget(null);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to delete content card.");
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
      setSectionTextDraft(content.section);
      setCards(content.cards);
      setContentSource(content.scope.source);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to create branch content.");
    } finally {
      setSaving(false);
    }
  };

  return <>
    <button className="edit-button" type="button" onClick={() => { setLoading(true); setError(""); setOpen(true); }}><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m15 5 4 4M4 20l4-.8L20 7a2.1 2.1 0 0 0-3-3L5 16z"/><path d="M13 20h8"/></svg><span>Edit</span></button>
    {modalPresence.mounted && <div className={`banner-modal-backdrop ${modalPresence.className}`} onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}><section className="banner-modal" role="dialog" aria-modal="true" aria-labelledby="global-standards-title">
      <header className="banner-modal-header"><div><p className="banner-modal-eyebrow">HOMEPAGE CONTENT</p><h2 id="global-standards-title">Global Standards</h2><p className="banner-modal-description">Update the section heading, description, and content cards.</p></div><button className="banner-modal-close" type="button" aria-label="Close editor" onClick={close}>×</button></header>

      {deletePresence.mounted && deletePresence.value && <div className={`confirm-dialog-backdrop ${deletePresence.className}`} onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setDeleteTarget(null); }}>
        <section className="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="delete-standard-title" aria-describedby="delete-standard-description">
          <div className="confirm-dialog-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 11v5m4-5v5"/></svg></div>
          <div className="confirm-dialog-copy"><p>DELETE CONTENT CARD</p><h2 id="delete-standard-title">Delete “{deletePresence.value.title}”?</h2><span id="delete-standard-description">{selectedBranchId ? "This card will be removed only from the selected branch." : "This corporate card and all of its linked branch copies will be permanently removed."}</span></div>
          <div className="confirm-dialog-actions"><button type="button" className="confirm-dialog-cancel" onClick={() => setDeleteTarget(null)} disabled={saving}>Cancel</button><button type="button" className="confirm-dialog-delete" onClick={() => deleteCard(deletePresence.value!)} disabled={saving}>{saving ? "Deleting…" : "Delete card"}</button></div>
        </section>
      </div>}

      {error && <p className="feature-editor-message is-error" role="alert">{error}</p>}

      <div className="banner-editor-list global-standards-editor">
        <div className="banner-modal-toolbar global-standards-toolbar"><span className="scope-toolbar-copy">{loading ? "Loading content cards…" : `${cards.length} content cards`}{selectedBranchId && <b className={`content-source-badge ${contentSource}`}>{contentSource === "branch" ? " Branch override" : " Corporate fallback"}</b>}</span><div className="banner-table-actions">{selectedBranchId && contentSource === "corporate" ? <button type="button" className="banner-new-button" onClick={createBranchOverride} disabled={loading || saving}>{saving ? "Creating…" : "Customize this section"}</button> : <><button className="banner-update-button" type="button" onClick={editSectionText} disabled={loading || saving}>Edit section text</button><button className="banner-new-button" type="button" onClick={startNewCard} disabled={loading || saving}><span aria-hidden="true">+</span> New card</button></>}</div></div>

        {editingSectionText && <article className="banner-editor-card"><div className="banner-form-grid">
          <label className="banner-field"><span>Sub heading</span><input value={sectionTextDraft.subheading} onChange={(event) => setSectionTextDraft((current) => ({ ...current, subheading: event.target.value }))} /></label>
          <label className="banner-field"><span>Main heading</span><input value={sectionTextDraft.heading} onChange={(event) => setSectionTextDraft((current) => ({ ...current, heading: event.target.value }))} /></label>
          <label className="banner-field banner-subtext-field"><span>Description</span><textarea rows={3} value={sectionTextDraft.description} onChange={(event) => setSectionTextDraft((current) => ({ ...current, description: event.target.value }))} /></label>
        </div><div className="global-standards-draft-actions"><button className="banner-cancel-button" type="button" onClick={() => setEditingSectionText(false)} disabled={saving}>Cancel</button><button className="banner-save-button" type="button" onClick={saveSectionText} disabled={saving}>{saving ? "Saving…" : "Save section text"}</button></div></article>}

        {draft && <article className="banner-editor-card"><div className="banner-form-grid">
          <label className="banner-field"><span>Card title</span><input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
          <label className="banner-field"><span>Order</span><input type="number" min="1" value={draft.order} onChange={(event) => setDraft({ ...draft, order: Number(event.target.value) })} /></label>
          <label className="banner-field banner-subtext-field"><span>Card description</span><textarea rows={3} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label>
        </div><div className="global-standards-draft-actions"><button className="banner-cancel-button" type="button" onClick={() => setDraft(null)} disabled={saving}>Cancel</button><button className="banner-save-button" type="button" onClick={saveCard} disabled={saving}>{saving ? "Saving…" : draft.id === 0 ? "Create card" : "Update card"}</button></div></article>}

        <div className="global-standards-card-list">{cards.map((card, index) => <article className="global-standards-card-row" key={card.id}><div className="global-standards-card-copy"><small>Card {index + 1} · Order {card.order}</small><strong>{card.title}</strong><p>{card.description}</p></div><div className="banner-table-actions"><button className="banner-update-button" type="button" onClick={() => { setDraft({ ...card }); setError(""); }} disabled={saving || (Boolean(selectedBranchId) && contentSource === "corporate")}>Update</button><button className="banner-delete-button" type="button" onClick={(event) => { event.stopPropagation(); setDeleteTarget(card); }} disabled={saving || (Boolean(selectedBranchId) && contentSource === "corporate")}>Delete</button></div></article>)}</div>
      </div>
      <footer className="banner-modal-footer"><button type="button" className="banner-cancel-button" onClick={close}>Close</button></footer>
    </section></div>}
  </>;
}

