"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAnimatedPresence } from "./use-animated-presence";

type Branch = { id: number; name: string; subdomain: string };

function branchLabel(branch: Branch) {
  return `${branch.name} · #${branch.id}`;
}

export default function BranchSelector() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const branchMode = searchParams.get("scope") === "branch";
  const branchIdParam = searchParams.get("branchId");
  const selectedId = Number(branchIdParam);
  const needsSelection = branchMode && !branchIdParam;
  const [branches, setBranches] = useState<Branch[]>([]);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const optionsPresence = useAnimatedPresence(open);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/branches", { signal: controller.signal })
      .then(async (response) => {
        const payload = (await response.json()) as { branches?: Branch[]; error?: string };
        if (!response.ok) throw new Error(payload.error || "Unable to load branches.");
        const nextBranches = payload.branches ?? [];
        setBranches(nextBranches);
        const selected = nextBranches.find((branch) => branch.id === selectedId);
        if (selected) setQuery(branchLabel(selected));
      })
      .catch((requestError: unknown) => {
        if (requestError instanceof Error && requestError.name !== "AbortError") setError(requestError.message);
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [selectedId]);

  useEffect(() => {
    if (needsSelection) {
      setOpen(true);
      setQuery("");
    }
  }, [needsSelection]);

  const filteredBranches = useMemo(() => {
    const sortedBranches = [...branches].sort((left, right) =>
      left.name.localeCompare(right.name, undefined, { sensitivity: "base" }) || left.id - right.id,
    );
    const search = query.toLowerCase().trim();
    if (!search || sortedBranches.some((branch) => branchLabel(branch) === query)) return sortedBranches;
    return sortedBranches.filter((branch) =>
      branch.name.toLowerCase().includes(search)
      || branch.subdomain.toLowerCase().includes(search)
      || String(branch.id).includes(search)
    );
  }, [branches, query]);

  const selectBranch = (branch: Branch) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("scope", "branch");
    params.set("branchId", String(branch.id));
    setQuery(branchLabel(branch));
    setOpen(false);
    router.push(`${pathname}?${params.toString()}`);
  };

  return <>
    {needsSelection && typeof document !== "undefined" && createPortal(<div className="branch-selection-backdrop" aria-hidden="true"/>, document.body)}
    <div className={`branch-selector${needsSelection ? " is-required" : ""}`}>
    <label htmlFor="branch-search">{needsSelection ? "Select a branch to continue" : "Branch"}</label>
    <div className={`branch-selector-control${open ? " is-open" : ""}`}>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 21V7l9-4 9 4v14M3 21h18M8 10h2m4 0h2m-8 4h2m4 0h2m-7 7v-4h4v4"/></svg>
      <input
        id="branch-search"
        value={query}
        placeholder={loading ? "Loading branches…" : needsSelection ? "Choose a branch name" : "Search branch name or ID"}
        autoComplete="off"
        onFocus={() => setOpen(true)}
        onChange={(event) => { setQuery(event.target.value); setOpen(true); }}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
      />
      <span>{branches.length}</span>
      {optionsPresence.mounted && <div className={`branch-selector-options ${optionsPresence.className}`}>
        {error ? <p>{error}</p> : filteredBranches.length ? filteredBranches.map((branch) => <button type="button" key={branch.id} onMouseDown={(event) => event.preventDefault()} onClick={() => selectBranch(branch)} className={branch.id === selectedId ? "is-selected" : ""}><strong>{branch.name}</strong><small>{branch.subdomain} · ID {branch.id}</small></button>) : <p>No matching branches.</p>}
      </div>}
    </div>
    </div>
  </>;
}
