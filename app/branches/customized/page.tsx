"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAnimatedValuePresence } from "../../use-animated-presence";

type CustomizedBranch = { id: number; name: string; sections: string[]; pages?: { name: string; sections: string[] }[] };
type ResetTarget = { type: "branch"; branch: CustomizedBranch } | { type: "all"; count: number };
export default function CustomizedBranchesPage() {
  const [branches, setBranches] = useState<CustomizedBranch[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | "all" | null>(null);
  const [error, setError] = useState("");
  const [resetTarget, setResetTarget] = useState<ResetTarget | null>(null);
  const resetPresence = useAnimatedValuePresence(resetTarget);
  const load = async () => {
    setLoading(true); setError("");
    try { const response = await fetch("/api/branch-overrides", { cache: "no-store" }); const data = await response.json(); if (!response.ok) throw new Error(data.error || "Unable to load customized branches."); setBranches(data.branches); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to load customized branches."); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const resetOverrides = async (target: ResetTarget) => {
    const isAll = target.type === "all";
    const branch = target.type === "branch" ? target.branch : null;
    setBusyId(isAll ? "all" : branch!.id); setError("");
    try {
      const url = isAll ? "/api/branch-overrides" : `/api/branch-overrides?branchId=${branch!.id}`;
      const response = await fetch(url, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || (isAll ? "Unable to reset all branches." : "Unable to reset this branch."));
      if (isAll) setBranches([]);
      else setBranches((current) => current.filter((item) => item.id !== branch!.id));
      setResetTarget(null);
    }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to reset branch content."); }
    finally { setBusyId(null); }
  };
  const closeReset = () => { if (busyId === null) setResetTarget(null); };
  return <main className="main-area">
    <header className="topbar"><div className="breadcrumbs"><Link href="/">CMS</Link><b>/</b><span>Branch</span><b>/</b><strong>Customized branches</strong></div></header>
    <section className="page-heading"><div><p className="eyebrow">BRANCH CONTENT</p><h1>Customized branches</h1><p className="subtitle">See branches with local content overrides and reset them to corporate content.</p></div></section>
    <section className="sections-card customized-branches-card"><div className="card-heading"><div><p className="eyebrow">BRANCH OVERRIDES</p><h2>{loading ? "Loading branches..." : `${branches.length} customized ${branches.length === 1 ? "branch" : "branches"}`}</h2></div><div className="branch-override-toolbar"><button className="banner-delete-button" type="button" onClick={() => setResetTarget({ type: "all", count: branches.length })} disabled={loading || branches.length === 0 || busyId !== null}>Reset all to corporate</button><button className="banner-update-button" type="button" onClick={() => void load()} disabled={loading || busyId !== null}>Refresh</button></div></div>
      {error && <p className="feature-editor-message is-error" role="alert">{error}</p>}
      {loading ? <div className="branch-overrides-empty">Loading customized branches...</div> : branches.length === 0 ? <div className="branch-overrides-empty"><strong>No customized branches</strong><span>Branches using corporate content will appear here after you create an override.</span></div> : <div className="branch-overrides-list">{branches.map((branch) => <article className="branch-override-row" key={branch.id}><div className="branch-override-copy"><strong>{branch.name}</strong><small>Branch ID {branch.id}</small>{(branch.pages ?? [{ name: "Pages", sections: branch.sections }]).map((page) => <div className="branch-override-page" key={page.name}><strong>{page.name}</strong><div className="branch-override-sections">{page.sections.map((section) => <span key={section}>{section}</span>)}</div></div>)}</div><div className="branch-override-actions"><Link className="banner-update-button" href={`/?scope=branch&branchId=${branch.id}`}>Manage</Link><button className="banner-delete-button" type="button" onClick={() => setResetTarget({ type: "branch", branch })} disabled={busyId !== null}>{busyId === branch.id ? "Resetting..." : "Reset to corporate"}</button></div></article>)}</div>}
    </section>
    {resetPresence.mounted && resetPresence.value && <div className={`confirm-dialog-backdrop ${resetPresence.className}`} onMouseDown={(event) => { if (event.target === event.currentTarget) closeReset(); }}><section className="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="reset-branch-title" aria-describedby="reset-branch-description"><div className="confirm-dialog-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M3 11a9 9 0 1 0 2.64-6.36L3 7.5M3 3v4.5h4.5M12 7v5l3 2"/></svg></div><div className="confirm-dialog-copy"><p>{resetPresence.value.type === "all" ? "RESET ALL BRANCHES" : "RESET BRANCH"}</p><h2 id="reset-branch-title">{resetPresence.value.type === "all" ? `Reset all ${resetPresence.value.count} customized branches?` : `Reset ${resetPresence.value.branch.name} to corporate?`}</h2><span id="reset-branch-description">{resetPresence.value.type === "all" ? "This removes all branch-specific content overrides and restores corporate content for every customized branch." : `This removes ${resetPresence.value.branch.sections.length} customized section override(s) and restores corporate content for this branch.`}</span></div><div className="confirm-dialog-actions"><button type="button" className="confirm-dialog-cancel" onClick={closeReset} disabled={busyId !== null}>Cancel</button><button type="button" className="confirm-dialog-delete" onClick={() => void resetOverrides(resetPresence.value!)} disabled={busyId !== null}>{busyId !== null ? "Resetting..." : resetPresence.value.type === "all" ? "Reset all branches" : "Reset to corporate"}</button></div></section></div>}
  </main>;
}
