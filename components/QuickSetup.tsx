import { HighlightedCode } from "@/components/HighlightedCode";

const repository = "https://github.com/BlockstreamResearch/simplicity-unchained";

export const buildCommand = `git clone ${repository}
cd simplicity-unchained
docker build -t simplicity-unchained-service .`;

export const runCommand = `docker run --rm \\
  --publish 127.0.0.1:30431:30431 \\
  --mount type=bind,src="$PWD/config.toml",dst=/app/config.toml,readonly \\
  simplicity-unchained-service`;

export const exampleConfig = `[service]
port = 30431
# Create one with: openssl rand -hex 32
private_key = "<64 hex characters>"
bitcoin_network = "testnet4"
liquid_network = "liquidtestnet"`;

function Code({ label, code, language }: { label: string; code: string; language: "docker" | "toml" }) {
  return <pre tabIndex={0} aria-label={label} className="min-w-0 overflow-x-auto rounded-xl bg-code p-4 text-xs leading-6 text-white/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
    <HighlightedCode code={code} language={language} />
  </pre>;
}

export function QuickSetup() {
  return <section id="quick-setup" aria-labelledby="quick-setup-heading" className="scroll-mt-6 border-y border-line bg-surface">
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
      <div className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">Run your own</p>
        <h2 id="quick-setup-heading" className="text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">Start a co-signing service</h2>
        <p className="text-sm text-muted">It runs in one Docker container and stores nothing but its key.</p>
      </div>
      <details className="group mt-6 rounded-xl border border-line bg-white">
        <summary className="cursor-pointer rounded-xl px-5 py-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Show the commands</summary>
        <div className="min-w-0 space-y-4 border-t border-line p-5 text-sm leading-relaxed text-muted">
          <p>Build the image:</p>
          <Code label="Build command" code={buildCommand} language="docker" />
          <p>Create <code>config.toml</code> in the same folder. The container runs as user ID <code>1000</code>, which must be able to read it:</p>
          <Code label="Example config.toml" code={exampleConfig} language="toml" />
          <p>Start the service:</p>
          <Code label="Run command" code={runCommand} language="docker" />
          <p>Back up <code>config.toml</code>. Without its key, only recovery can spend the contracts that depend on it.</p>
        </div>
      </details>
      <a href={`${repository}/blob/master/service/README.md`} target="_blank" rel="noopener noreferrer"
        className="mt-3 inline-flex text-sm font-medium text-brand hover:underline">Service documentation &rarr;</a>
    </div>
  </section>;
}
