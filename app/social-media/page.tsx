"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type SocialLink = { label: string; url: string; order: number };
const defaults: SocialLink[] = [
  { label: "FB", url: "https://facebook.com", order: 1 },
  { label: "IG", url: "https://instagram.com", order: 2 },
  { label: "TW", url: "https://x.com", order: 3 },
  { label: "IN", url: "https://linkedin.com", order: 4 },
];

export default function SocialMediaPage() {
  const [links, setLinks] = useState<SocialLink[]>(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/social-media", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load social media links.");
      setLinks(Array.isArray(data.links) ? data.links.map((link: SocialLink, index: number) => ({ ...link, order: Number(link.order) || index + 1 })).sort((a: SocialLink, b: SocialLink) => a.order - b.order) : defaults);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load social media links.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const save = async () => {
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/social-media", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ links }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to save social media links.");
      setLinks(data.links); setNotice("Social media links saved.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to save social media links.");
    } finally { setSaving(false); }
  };

  return <main className="main-area about-content-page">
    <header className="topbar"><div className="breadcrumbs"><Link href="/">CMS</Link><b>/</b><span>Corporate</span><b>/</b><strong>Social Media</strong></div><Link className="view-button" href="/">Back to homepage</Link></header>
    <section className="page-heading"><div><p className="eyebrow">CORPORATE WEBSITE</p><h1>Social media</h1><p className="subtitle">Manage the social media links displayed on the website.</p></div></section>
    <section className="sections-card" aria-labelledby="social-media-title">
      <div className="card-heading"><div><p className="eyebrow">CONTENT MANAGEMENT</p><h2 id="social-media-title">Social media links</h2></div><button className="banner-update-button" type="button" onClick={() => void load()} disabled={loading || saving}>Refresh</button></div>
      {error && <p className="feature-editor-message is-error" role="alert" style={{ margin: "12px 0" }}>{error}</p>}
      {notice && <p className="content-source-note branch" role="status" style={{ margin: "12px 0" }}>{notice}</p>}
      {loading ? <div className="branch-overrides-empty">Loading social media links...</div> : <>
        <div className="about-content-group-heading"><div className="group-label">Profiles</div><div className="about-content-group-actions"><button className="about-content-action" type="button" onClick={() => { setLinks((current) => [...current, { label: "", url: "", order: current.length + 1 }]); setNotice(""); }} disabled={saving || links.length >= 12}><span aria-hidden="true">+</span><span>Add profile</span></button></div></div>
        <p className="about-content-description">Edit the short label and destination URL for each social profile.</p>
        <div className="navigation-link-list social-link-list">{links.map((link, index) => <div className="social-profile-row" key={`social-${index}`}>
          <label className="banner-field"><span>Order</span><input type="number" min="1" value={link.order} onChange={(event) => { setLinks((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, order: Number(event.target.value) } : item)); setNotice(""); }} disabled={saving}/></label>
          <label className="banner-field"><span>Short label</span><input maxLength={8} value={link.label} onChange={(event) => { setLinks((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, label: event.target.value.toUpperCase() } : item)); setNotice(""); }} placeholder="e.g. FB" disabled={saving}/></label>
          <label className="banner-field"><span>Profile URL</span><input type="url" value={link.url} onChange={(event) => { setLinks((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, url: event.target.value } : item)); setNotice(""); }} placeholder="https://..." disabled={saving}/></label>
          <button className="about-banner-link-remove" type="button" aria-label={`Remove ${link.label || "social profile"}`} onClick={() => { setLinks((current) => current.filter((_, itemIndex) => itemIndex !== index)); setNotice(""); }} disabled={saving || links.length <= 1}>×</button>
        </div>)}</div>
        <div className="social-media-preview"><span>Footer preview</span><div>{[...links].sort((a, b) => a.order - b.order).map((link, index) => <span className="social-media-preview-chip" key={`preview-${index}`}>{link.label || "--"}</span>)}</div></div>
        <div className="navigation-save-row"><button className="banner-save-button" type="button" onClick={() => void save()} disabled={saving || links.some((link) => !link.label.trim() || !link.url.trim() || !Number.isInteger(link.order) || link.order < 1)}>{saving ? "Saving..." : "Save social links"}</button></div>
      </>}
    </section>
    <footer className="page-footer"><span>© 2026 Sri Chaitanya Schools</span><span>CMS <i/> Corporate</span></footer>
  </main>;
}
