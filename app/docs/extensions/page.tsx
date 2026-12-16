import type { Metadata } from "next";
import Link from "next/link";

const repository = "https://github.com/BlockstreamResearch/simplicity-unchained";

const manifest = `[package]
name = "example_jets"
version = "0.1.0"
edition = "2024"

[lib]
crate-type = ["cdylib"]

[dependencies]
simplicity-unchained-jet-abi = "0.2.1"`;

const source = `use jet_plugin_abi::{CFrameItem, JetEnv, read_bits, write_bits};

/// fn divide(a: u64, b: u64) -> u64: fails if b is zero.
unsafe extern "C" fn divide(
    dst: *mut CFrameItem,
    mut src: CFrameItem,
    _: *const JetEnv,
) -> bool {
    let [a, b] = [0; 2].map(|_: u64| unsafe { read_bits(&mut src, 64) });
    let Some(quotient) = a.checked_div(b) else {
        return false;
    };
    unsafe { write_bits(&mut *dst, quotient, 64) };
    true
}

jet_plugin_abi::register_jets! {
    base: Bitcoin, // or Elements for Liquid
    jets: {
        divide: "*ll" -> "l" {
            cost_milliweight: 200,
            code: 0b1111_1111_10,
            code_len: 10,
            cmr: [0xa3; 32], // use 32 random bytes
        },
    },
}`;

const config = `[service]
# …
jet_plugin = "/app/plugins/libexample_jets.so"`;

function CodeBlock({ title, code }: { title: string; code: string }) {
  return <div className="min-w-0 overflow-hidden rounded-xl border border-line">
    <p className="border-b border-line bg-surface px-4 py-2 text-xs font-medium">{title}</p>
    <pre className="overflow-x-auto bg-code p-4 text-xs leading-6 text-white/85" tabIndex={0} aria-label={title}><code>{code}</code></pre>
  </div>;
}

export const metadata: Metadata = {
  title: "Custom jets | Simplicity Unchained",
  description: "Write a Rust plugin with custom jets and load it into a co-signing service.",
};

export default function ExtensionsPage() {
  return <main className="mx-auto max-w-4xl space-y-8 px-4 py-8 text-sm leading-relaxed text-muted [overflow-wrap:anywhere] sm:px-6 sm:py-12">
    <nav aria-label="Documentation navigation" className="flex flex-wrap gap-6 text-brand">
      <Link href="/" className="hover:underline">Home</Link>
      <Link href="/docs" className="hover:underline">Docs</Link>
    </nav>
    <header className="space-y-4">
      <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">Custom jets</h1>
      <p className="text-base"><a href="https://docs.simplicity-lang.org/glossary/#jet" target="_blank" rel="noopener noreferrer" className="text-brand underline">Jets</a> are the built-in functions of Simplicity. Custom jets are functions that you add yourself. They aren&apos;t part of Simplicity, so they work only with a service that has loaded your plugin.</p>
      <p className="text-base">A plugin is a native library. Your service loads one, and clients load the same one to compile and check programs that use it. This demo runs in a browser, so it can&apos;t use plugins.</p>
    </header>
    <section className="space-y-4">
      <h2 className="text-xl font-semibold text-ink">Write the plugin</h2>
      <CodeBlock title="Cargo.toml" code={manifest} />
      <CodeBlock title="src/lib.rs" code={source} />
      <p>Programs call this jet as <code>jet::divide(a, b)</code>. A jet must read and write exactly as many bits as its types have. Nothing checks this, and a mistake corrupts memory.</p>
    </section>
    <section className="space-y-4">
      <h2 className="text-xl font-semibold text-ink">Load it</h2>
      <p>Build the library for the platform that the service runs on, and add its path to the configuration:</p>
      <CodeBlock title="config.toml" code={config} />
      <p>A plugin runs with the rights of the service and takes part in deciding what gets signed. Only use one that you built or reviewed.</p>
    </section>
    <section className="space-y-4">
      <h2 className="text-xl font-semibold text-ink">Change it later</h2>
      <p>You can add jets at any time. Never change or remove a jet while contracts that use it hold coins. Add a new one with another name, <code>code</code> and <code>cmr</code> instead.</p>
      <p><a href={`${repository}/blob/master/core/README.md`} target="_blank" rel="noopener noreferrer" className="text-brand underline">Full plugin guide</a></p>
    </section>
  </main>;
}
