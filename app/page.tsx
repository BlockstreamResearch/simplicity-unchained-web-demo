import Link from "next/link";
import { Wordmark } from "@/components/Wordmark";
import { QuickSetup } from "@/components/QuickSetup";
import { VaultExample } from "@/components/VaultExample";
import { buttonPrimary } from "@/components/ui";

const repository = "https://github.com/BlockstreamResearch/simplicity-unchained";
const sdkDocs = "https://docs.rs/simplicity-unchained-client";
const sectionLabel = "text-xs font-semibold uppercase tracking-[0.18em] text-muted";
const heading = "text-3xl font-semibold leading-tight tracking-tight sm:text-4xl";
const primary = `${buttonPrimary} px-6 py-3 text-base`;

function Arrow() {
  return <svg aria-hidden="true" className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12h14m-6-6 6 6-6 6" />
  </svg>;
}

function PolicyPreview() {
  return <figure className="min-w-0 rounded-2xl border border-line bg-surface p-3 sm:p-5">
    <figcaption className="mb-4 flex flex-wrap items-center justify-between gap-2 px-1">
      <span className="text-xs font-medium text-muted">A program with a spending limit</span>
      <span className="text-[10px] uppercase tracking-widest text-muted">Simplified</span>
    </figcaption>
    <div className="overflow-hidden rounded-xl border border-line bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <span className="text-sm font-medium">Spending limit</span>
        <span className="rounded-full bg-brand-tint px-2.5 py-1 text-xs font-medium text-brand">SimplicityHL</span>
      </div>
      <div className="bg-code p-5 font-mono text-[11px] leading-7 text-white/80 sm:text-xs">
        <p><span className="text-brand-soft">fn</span> main() {"{"}</p>
        <div className="border-l border-white/10 pl-4">
          <p className="text-white/40">{"// What goes in, minus what comes back"}</p>
          <p className="break-words">let spent: u64 = spent_by_contract();</p>
          <p className="break-words">assert!(jet::le_64(spent, <span className="text-success-dot">50000</span>));</p>
          <p className="break-words">assert!(jet::le_64(jet::fee(), <span className="text-success-dot">2000</span>));</p>
        </div>
        <p>{"}"}</p>
      </div>
      <div className="grid grid-cols-2 divide-x divide-line border-b border-line text-sm">
        <div className="p-5"><p className="text-xs text-muted">Per transaction</p><p className="mt-2 font-medium">Up to 50,000 sats</p></div>
        <div className="p-5"><p className="text-xs text-muted">Fee</p><p className="mt-2 font-medium">Up to 2,000 sats</p></div>
      </div>
      <div className="flex items-center justify-between gap-3 px-5 py-4 text-xs">
        <span className="text-muted">Your signature</span><Arrow /><span className="font-medium text-brand">Program check</span><Arrow /><span className="text-muted">Service signature</span>
      </div>
    </div>
  </figure>;
}

export default function LandingPage() {
  return <div className="min-h-screen bg-white text-ink">
    <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-4 py-7 sm:px-6 sm:py-10">
      <Wordmark large />
      <nav aria-label="Main navigation" className="flex flex-wrap items-center gap-5 text-sm sm:gap-7">
        <a href="https://simplicity-lang.org" target="_blank" rel="noopener noreferrer" className="hover:text-brand">About Simplicity</a>
        <Link href="/docs" className="hover:text-brand">Docs</Link>
        <a href="#quick-setup" className="hover:text-brand">Quick setup</a>
        <Link href="/demo" className={buttonPrimary}>Open demo <Arrow /></Link>
      </nav>
    </header>
    <main>
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-20 pt-12 sm:px-6 sm:pb-28 sm:pt-20 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
        <div className="space-y-7">
          <p className={sectionLabel}>Simplicity Unchained</p>
          <h1 className="text-4xl font-semibold leading-[1.08] tracking-[-0.04em] sm:text-5xl lg:text-[3.5rem]">
            Your rules.<br />Checked before<br /><span className="text-brand">every signature.</span>
          </h1>
          <p className="max-w-lg text-base leading-relaxed text-muted sm:text-lg">Write spending rules for your Bitcoin or Liquid wallet as a SimplicityHL program. A co-signing service runs your program on every transaction, and signs only if it succeeds.</p>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/demo" className={primary}>Try it on testnet <Arrow /></Link>
            <a href={repository} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm font-medium hover:text-brand">Explore the code <Arrow /></a>
          </div>
          <p className="text-xs text-muted">Bitcoin Testnet4 and Liquid Testnet. Open source.</p>
        </div>
        <PolicyPreview />
      </section>

      <section id="policies" className="bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="max-w-2xl space-y-4">
            <p className={sectionLabel}>Why Simplicity Unchained</p>
            <h2 className={heading}>Rules that a signature alone can&apos;t give you.</h2>
            <p className="text-base leading-relaxed text-muted">A stolen key can normally spend everything. With a <a href="https://docs.simplicity-lang.org/glossary/#program" target="_blank" rel="noopener noreferrer" className="text-brand underline">SimplicityHL program</a>, it can spend only what your rules allow. The network doesn&apos;t need to support Simplicity, because the rules run in the service.</p>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {[
              ["01", "Rules you can read", "Limit amounts and fees, allow certain recipients, make coins rest or ask for a second approval. Each example is a SimplicityHL program that you can read and change."],
              ["02", "A normal wallet", "A contract is a Taproot wallet with a standard descriptor and as many addresses as you need. On Bitcoin, BDK does the rest of the wallet."],
              ["03", "A way out", "If the service disappears, your recovery key can move the coins alone after a delay that you choose."],
            ].map(([number, title, text]) => <div key={number} className="rounded-xl border border-line bg-white p-6">
              <span className="font-mono text-xs text-brand">{number}</span>
              <h3 className="mt-6 text-lg font-semibold">{title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-muted">{text}</p>
            </div>)}
          </div>
        </div>
      </section>

      <VaultExample />

      <section id="how-it-works" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <div className="space-y-4 text-center"><p className={sectionLabel}>How it works</p><h2 className={heading}>From a program to a payment in three steps.</h2></div>
        <ol className="mt-12 grid gap-8 md:grid-cols-3 md:gap-12">
          {[
            ["Choose a program", "Start with an example or write your own. The demo creates a contract and checks that the service agrees on its address."],
            ["Fund it", "Send test coins from a faucet to the address. The demo finds them."],
            ["Pay", "Review the payment and see whether the program accepts it. If it does, the service signs and you send the transaction."],
          ].map(([title, text], index) => <li key={title} className="space-y-4">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-brand-tint text-sm font-semibold text-brand">{index + 1}</span>
            <h3 className="text-lg font-semibold">{title}</h3><p className="text-sm leading-relaxed text-muted">{text}</p>
          </li>)}
        </ol>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 sm:pb-24">
        <div className="mb-9 max-w-2xl space-y-4"><p className={sectionLabel}>Two networks</p><h2 className={heading}>The same rules on<br />Bitcoin and Liquid.</h2></div>
        <div className="grid gap-5 md:grid-cols-2">
          {[
            { name: "Bitcoin Testnet4", profile: "bitcoin-native", text: "Programs use the standard Bitcoin jets to read inputs, outputs, fees and locks.", href: "/docs?network=testnet4#jets" },
            { name: "Liquid Testnet", profile: "liquid-native", text: "Programs use the standard Elements jets and can limit each asset separately. Amounts stay confidential on-chain. The service sees them to run the program.", href: "/docs?network=liquidtestnet#jets" },
          ].map((network) => <div key={network.name} className="rounded-2xl border border-line p-6 sm:p-8">
            <p className="font-mono text-xs font-medium text-brand">{network.profile}</p><h3 className="mt-3 text-2xl font-semibold tracking-tight">{network.name}</h3>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-muted">{network.text}</p>
            <div className="mt-8 border-t border-line pt-5">
              <Link href={network.href} className="inline-flex items-center gap-2 text-sm font-medium text-brand hover:underline">Browse the jets <Arrow /></Link>
            </div>
          </div>)}
        </div>
      </section>

      <section id="sdk" className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 sm:pb-24">
        <div className="grid gap-6 border-t border-line pt-10 md:grid-cols-2 md:gap-12">
          <div className="space-y-4"><p className={sectionLabel}>Rust SDK</p><h2 className={heading}>Build it into<br />your wallet.</h2></div>
          <div className="min-w-0 space-y-5">
            <p className="text-base leading-relaxed text-muted">On Bitcoin, the SDK adds Simplicity programs to a BDK wallet. BDK finds coins, builds transactions and signs, and the SDK creates the contract and gets the service&apos;s signature. For Liquid, it has its own wallet functions. This demo runs on it too.</p>
            <pre tabIndex={0} aria-label="Install command" className="overflow-x-auto rounded-xl bg-code p-4 text-xs leading-6 text-white/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"><code>cargo add simplicity-unchained-client</code></pre>
            <p className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium text-brand">
              <a href={sdkDocs} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 hover:underline">Read the guide <Arrow /></a>
              <a href="https://crates.io/crates/simplicity-unchained-client" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 hover:underline">crates.io <Arrow /></a>
            </p>
          </div>
        </div>
      </section>

      <section id="extensions" className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 sm:pb-24">
        <div className="grid gap-6 border-t border-line pt-10 md:grid-cols-2 md:gap-12">
          <div className="space-y-4"><p className={sectionLabel}>Custom jets</p><h2 className={heading}>Add functions<br />of your own.</h2></div>
          <div className="space-y-5">
            <p className="text-base leading-relaxed text-muted">A <a href="https://docs.simplicity-lang.org/glossary/#jet" target="_blank" rel="noopener noreferrer" className="text-brand underline">jet</a> is a built-in function that programs can call. If the standard ones aren&apos;t enough, write your own in a Rust plugin. Custom jets aren&apos;t part of Simplicity, so they work only with a service that has loaded your plugin.</p>
            <Link href="/docs/extensions" className="inline-flex items-center gap-2 text-sm font-medium text-brand hover:underline">Write a plugin <Arrow /></Link>
          </div>
        </div>
      </section>

      <QuickSetup />

      <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 sm:pb-24">
        <div className="flex flex-col items-start justify-between gap-8 rounded-2xl bg-brand-tint p-7 sm:p-12 lg:flex-row lg:items-center">
          <div className="max-w-xl space-y-4"><p className={sectionLabel}>Try it</p><h2 className={heading}>Write a rule. See it run.</h2><p className="text-sm leading-relaxed text-muted">Examples, an editor and a searchable list of jets, all in your browser. You don&apos;t need a wallet.</p></div>
          <Link href="/demo" className={`${primary} shrink-0`}>Open demo <Arrow /></Link>
        </div>
      </section>
    </main>
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between">
        <Wordmark />
        <nav aria-label="Footer navigation" className="flex flex-wrap gap-6 text-sm text-muted">
          <Link href="/docs" className="hover:text-brand">Documentation</Link>
          <a href={sdkDocs} target="_blank" rel="noopener noreferrer" className="hover:text-brand">Rust SDK</a>
          <a href={repository} target="_blank" rel="noopener noreferrer" className="hover:text-brand">GitHub</a>
          <a href="https://simplicity-lang.org" target="_blank" rel="noopener noreferrer" className="hover:text-brand">Simplicity</a>
        </nav>
        <p className="text-xs text-muted">Open source.</p>
      </div>
    </footer>
  </div>;
}
