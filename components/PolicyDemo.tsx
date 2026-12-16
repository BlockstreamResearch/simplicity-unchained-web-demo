"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import type { DemoNetwork } from "@/services/networks";

// The keys and the policy compiler exist only in the browser.
const Workspace = dynamic(() => import("./Workspace").then((module) => module.Workspace), {
  ssr: false,
  loading: () => <p role="status" className="p-8 text-sm text-muted">Loading…</p>,
});

export function PolicyDemo() {
  const [network, setNetwork] = useState<DemoNetwork>("testnet4");
  const [visited, setVisited] = useState<DemoNetwork[]>(["testnet4"]);
  function change(next: DemoNetwork) {
    setNetwork(next);
    if (!visited.includes(next)) setVisited([...visited, next]);
  }
  // Both stay mounted, so switching networks doesn't lose keys.
  return visited.map((id) => <div key={id} hidden={id !== network}><Workspace network={id} onNetworkChange={change} /></div>);
}
