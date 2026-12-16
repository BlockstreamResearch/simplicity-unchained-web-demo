"use client";

import { useEffect, useState } from "react";
import type { Jet } from "@/services/lib";
import { DEMO_NETWORKS, type DemoNetwork } from "@/services/networks";
import { buttonSecondary, Callout, inputClass } from "./ui";

const PAGE = 60;

/** Removes the markup of Rust documentation. */
const plain = (text: string) => text.replace(/\[(`[^`]+`)\]/g, "$1").replaceAll("`", "");

export function JetReference() {
  const [network, setNetwork] = useState<DemoNetwork>();
  const [jets, setJets] = useState<Jet[]>([]);
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [error, setError] = useState("");

  useEffect(() => {
    const selected = new URLSearchParams(window.location.search).get("network") === "liquidtestnet" ? "liquidtestnet" : "testnet4";
    const load = async () => {
      const { lib } = await import("@/services/wasm");
      setNetwork(selected);
      setJets(lib.jets({ network: selected }));
    };
    load().catch((failure: unknown) => setError(failure instanceof Error ? failure.message : String(failure)));
  }, []);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = jets.filter(({ signature, description }) => words.every((word) => `${signature} ${description}`.toLowerCase().includes(word)));

  return <section className="space-y-4" aria-labelledby="jets">
    <h2 id="jets" className="text-xl font-semibold">Jets</h2>
    <p className="max-w-2xl text-sm text-muted"><a href="https://docs.simplicity-lang.org/glossary/#jet" target="_blank" rel="noopener noreferrer" className="text-brand underline">Jets</a> are the built-in functions of Simplicity. These are the standard ones that programs can call{jets.length ? `, ${jets.length} in all` : ""}.</p>
    <div className="grid gap-3 sm:grid-cols-[14rem_1fr]">
      <select aria-label="Network" className={inputClass} value={network ?? "testnet4"} onChange={(event) => window.location.assign(`/docs?network=${event.target.value}#jets`)}>
        {Object.entries(DEMO_NETWORKS).map(([id, { label }]) => <option value={id} key={id}>{label}</option>)}
      </select>
      <input className={inputClass} aria-label="Search jets" placeholder="Search, for example: output script" value={query} onChange={(event) => { setQuery(event.target.value); setShown(PAGE); }} />
    </div>
    {error && <Callout tone="danger">{error}</Callout>}
    {!error && !jets.length && <p role="status" className="text-sm text-muted">Loading…</p>}
    {jets.length > 0 && !found.length && <p className="text-sm text-muted">No jet matches.</p>}
    <dl className="divide-y divide-line rounded-xl border border-line bg-white">
      {found.slice(0, shown).map(({ name, signature, description }) => <div key={name} className="space-y-1 p-4 [overflow-wrap:anywhere]">
        <dt className="font-mono text-sm text-brand">{signature}</dt>
        <dd className="whitespace-pre-line text-sm text-muted">{plain(description)}</dd>
      </div>)}
    </dl>
    {found.length > shown && <button type="button" className={buttonSecondary} onClick={() => setShown(shown + PAGE)}>Show more</button>}
  </section>;
}
