import type { Metadata } from "next";
import Link from "next/link";
import { JetReference } from "@/components/JetReference";

const repository = "https://github.com/BlockstreamResearch/simplicity-unchained/blob/master";

export const metadata: Metadata = {
  title: "Docs | Simplicity Unchained",
  description: "How contracts, policies, co-signing and recovery work, and the jets that policies can use.",
};

export default function DocsPage() {
  return <main className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6">
    <header className="space-y-3">
      <nav aria-label="Documentation navigation" className="flex gap-6 text-sm text-brand">
        <Link href="/" className="hover:underline">Home</Link>
        <Link href="/demo" className="hover:underline">Demo</Link>
      </nav>
      <h1 className="text-3xl font-semibold tracking-tight">How it works</h1>
    </header>
    <section className="max-w-3xl space-y-4 text-sm leading-relaxed text-muted">
      <h2 className="text-xl font-semibold text-ink">Contracts</h2>
      <p>A contract is a Taproot wallet. You and the co-signing service spend from it together, or your recovery key spends from it alone after a delay.</p>
      <p>The service derives its key for the contract from the policy, your keys and the delay. Changing any of them gives another wallet, so nobody can swap the policy later.</p>
      <h2 className="pt-4 text-xl font-semibold text-ink">Payments</h2>
      <p>Your browser builds the transaction and runs the policy. If the policy accepts, the service checks and runs everything again, and signs. Your browser verifies that signature and adds yours. The service never gets your signature, so it can&apos;t send a transaction on its own.</p>
      <p>Policies see every address of the contract as one. They can tell which coins come from the contract and which outputs go back to it.</p>
      <h2 className="pt-4 text-xl font-semibold text-ink">Liquid</h2>
      <p>Amounts stay confidential on-chain. The contract has its own blinding key, so the service can read its amounts to check the policy, and you can recover with only the contract and the recovery key.</p>
      <p>If a policy allows only certain recipients, payments to them aren&apos;t confidential. Otherwise a thief could blind a payment so that the recipient can&apos;t use it.</p>
      <h2 className="pt-4 text-xl font-semibold text-ink">Read more</h2>
      <ul className="space-y-1 text-brand">
        {[
          ["client/README.md", "Rust SDK"],
          ["cli/README.md", "Command-line client"],
          ["policy/README.md", "Specification of both profiles"],
        ].map(([path, title]) => <li key={path}><a href={`${repository}/${path}`} target="_blank" rel="noopener noreferrer" className="underline">{title}</a></li>)}
        <li><Link href="/docs/extensions" className="underline">Custom jets</Link></li>
      </ul>
    </section>
    <JetReference />
  </main>;
}
