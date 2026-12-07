"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type NavigationLink = { label: string; url: string };
type NavigationButton = { text: string; url: string };
type NavigationSettings = { links: NavigationLink[]; buttons: NavigationButton[] };
const defaults: NavigationSettings = {
  links: [
    { label: "Home", url: "/" },
    { label: "About Us", url: "/about-us" },
    { label: "Academics", url: "/academics" },
    { label: "Facilities", url: "/facilities" },
    { label: "Admissions", url: "/admissions" },
    { label: "Gallery", url: "/gallery" },
    { label: "Contact Us", url: "/contact-us" },
  ],
  buttons: [{ text: "Enquire Now", url: "#admission-enquiry" }],
};

export default function NavigationPage() {
  const [settings, setSettings] = useState<NavigationSettings>(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/navigation", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Unable to load navigation settings.");
        if (active) setSettings({ links: Array.isArray(data.links) ? data.links : defaults.links, buttons: Array.isArray(data.buttons) ? data.buttons : defaults.buttons });
      })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Unable to load navigation settings."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const updateLink = (index: number, changes: Partial<NavigationLink>) => {
    setSettings((current) => ({ ...current, links: current.links.map((link, itemIndex) => itemIndex === index ? { ...link, ...changes } : link) }));
    setNotice("");
  };

  const save = async () => {
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/navigation", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(settings) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to save navigation settings.");
      setSettings(data); setNotice("Navigation settings saved.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to save navigation settings.");
    } finally { setSaving(false); }
  };

  return <main className="main-area about-content-page">
    <header className="topbar"><div className="breadcrumbs"><Link href="/">CMS</Link><b>/</b><span>Corporate</span><b>/</b><strong>Website Navigation</strong></div><Link className="view-button" href="/">Back to homepage</Link></header>
    <section className="page-heading"><div><p className="eyebrow">CORPORATE WEBSITE</p><h1>Website navigation</h1><p className="subtitle">Manage the navbar links and buttons shown on the corporate website.</p></div></section>
    <section className="sections-card" aria-labelledby="navigation-title">
      <div className="card-heading"><div><p className="eyebrow">CONTENT MANAGEMENT</p><h2 id="navigation-title">Navbar content</h2></div><button className="banner-update-button" type="button" onClick={() => window.location.reload()} disabled={loading || saving}>Refresh</button></div>
      {error && <p className="feature-editor-message is-error" role="alert" style={{ margin: "12px 0" }}>{error}</p>}
      {notice && <p className="content-source-note branch" role="status" style={{ margin: "12px 0" }}>{notice}</p>}
      {loading ? <div className="branch-overrides-empty">Loading navbar settings...</div> : <>
        <div className="about-content-group-heading"><div className="group-label">Navigation links</div><div className="about-content-group-actions"><button className="about-content-action" type="button" onClick={() => setSettings((current) => ({ ...current, links: [...current.links, { label: "", url: "" }] }))} disabled={saving}><span aria-hidden="true">+</span><span>Add link</span></button></div></div>
        <p className="about-content-description">Set each menu label and its destination URL. The search box is not managed here.</p>
        <div className="navigation-link-list">{settings.links.map((link, index) => <div className="about-banner-link-row" key={`nav-${index}`}>
          <label className="banner-field"><span>Link text</span><input value={link.label} onChange={(event) => updateLink(index, { label: event.target.value })} placeholder="e.g. About Us" disabled={saving}/></label>
          <label className="banner-field"><span>Link URL</span><input value={link.url} onChange={(event) => updateLink(index, { url: event.target.value })} placeholder="e.g. /about-us" disabled={saving}/></label>
          <button className="about-banner-link-remove" type="button" aria-label={`Remove ${link.label || "navigation link"}`} onClick={() => setSettings((current) => ({ ...current, links: current.links.filter((_, itemIndex) => itemIndex !== index) }))} disabled={saving}>×</button>
        </div>)}</div>
        <div className="about-content-group-heading navigation-button-heading"><div className="group-label">Buttons</div><div className="about-content-group-actions"><button className="about-content-action" type="button" onClick={() => setSettings((current) => ({ ...current, buttons: [...current.buttons, { text: "", url: "" }] }))} disabled={saving}><span aria-hidden="true">+</span><span>Add button</span></button></div></div>
        <p className="about-content-description">Create and edit buttons displayed beside the navigation links.</p>
        <div className="navigation-link-list">{settings.buttons.map((button, index) => <div className="navigation-button-row" key={`button-${index}`}>
          <label className="banner-field"><span>Button text</span><input value={button.text} onChange={(event) => setSettings((current) => ({ ...current, buttons: current.buttons.map((item, itemIndex) => itemIndex === index ? { ...item, text: event.target.value } : item) }))} placeholder="e.g. Enquire Now" disabled={saving}/></label>
          <label className="banner-field"><span>Button URL</span><input value={button.url} onChange={(event) => setSettings((current) => ({ ...current, buttons: current.buttons.map((item, itemIndex) => itemIndex === index ? { ...item, url: event.target.value } : item) }))} placeholder="e.g. #admission-enquiry" disabled={saving}/></label>
          <button className="about-banner-link-remove" type="button" aria-label={`Remove ${button.text || "button"}`} onClick={() => setSettings((current) => ({ ...current, buttons: current.buttons.filter((_, itemIndex) => itemIndex !== index) }))} disabled={saving}>×</button>
        </div>)}</div>
        <div className="navigation-save-row"><button className="banner-save-button" type="button" onClick={() => void save()} disabled={saving || settings.links.some((link) => !link.label.trim() || !link.url.trim()) || settings.buttons.some((button) => !button.text.trim() || !button.url.trim())}>{saving ? "Saving..." : "Save navigation"}</button></div>
      </>}
    </section>
    <footer className="page-footer"><span>© 2026 Sri Chaitanya Schools</span><span>CMS <i/> Corporate</span></footer>
  </main>;
}
