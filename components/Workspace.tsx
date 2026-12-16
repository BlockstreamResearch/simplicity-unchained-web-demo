"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { blocksLeft, broadcast, findCoins, tipHeight, type FoundCoin } from "@/services/explorer";
import { DEFAULT_FIELDS, examplesFor, fieldLabel, policySource, whole, type FieldName } from "@/services/examples";
import { cosign, createContract, getCapabilities, randomKeys, readBackup, type Backup } from "@/services/flow";
import type { Approval, Built, ContractInfo, Finalized, SpendInput, Verdict } from "@/services/lib";
import { DEMO_NETWORKS, LBTC, type DemoNetwork } from "@/services/networks";
import { lib } from "@/services/wasm";
import { CodeEditor } from "./CodeEditor";
import { PolicyHeader, type ServiceStatus } from "./PolicyHeader";
import { buttonPrimary, buttonSecondary, Callout, inputClass, panelClass, Pill, shorten } from "./ui";

const CUSTOM = "custom";
const message = (failure: unknown) => (failure instanceof Error ? failure.message : String(failure));

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block min-w-0 space-y-1.5"><span className="block text-xs font-medium text-ink">{label}</span>{children}</label>;
}

function Card({ children }: { children: ReactNode }) {
  return <div className="min-w-0 space-y-3 rounded-xl bg-white p-4 sm:p-5">{children}</div>;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className={`${panelClass} space-y-4`} aria-label={title}>
    <h2 className="font-semibold">{title}</h2>
    {children}
  </section>;
}

/** A created contract with what is needed to use it. */
interface Active extends Backup {
  info: ContractInfo;
}

export function Workspace({ network, onNetworkChange }: { network: DemoNetwork; onNetworkChange: (network: DemoNetwork) => void }) {
  const config = DEMO_NETWORKS[network];
  const liquid = config.chain === "liquid";
  const examples = examplesFor(network);

  const [status, setStatus] = useState<ServiceStatus>("checking");
  const [serviceError, setServiceError] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const [keys, setKeys] = useState(randomKeys);
  const [exampleId, setExampleId] = useState(examples[0].id);
  const [fields, setFields] = useState(DEFAULT_FIELDS);
  const [custom, setCustom] = useState("");
  const [witness, setWitness] = useState("{}");
  const [recoveryBlocks, setRecoveryBlocks] = useState("144");
  const [active, setActive] = useState<Active>();
  const [saved, setSaved] = useState(false);

  const [coins, setCoins] = useState<FoundCoin[]>();
  const [tip, setTip] = useState(0);
  const [coinError, setCoinError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("10000");
  const [asset, setAsset] = useState(LBTC);
  const [feeRate, setFeeRate] = useState(config.feeRate);
  const [waitBlocks, setWaitBlocks] = useState("0");

  const [built, setBuilt] = useState<Built>();
  const [approval, setApproval] = useState<Approval>();
  const [finished, setFinished] = useState<Finalized>();
  const [sent, setSent] = useState("");
  const [recoverTo, setRecoverTo] = useState("");
  const [recovered, setRecovered] = useState("");

  const example = examples.find(({ id }) => id === exampleId);
  const jetNames = useMemo(() => lib.jets({ network }).map(({ name }) => name), [network]);
  const generated = useMemo(() => {
    if (!example) return { source: custom, error: "" };
    try {
      return { source: policySource(lib, network, example, fields, keys.approver), error: "" };
    } catch (failure) {
      return { source: "", error: message(failure) };
    }
  }, [example, custom, fields, keys.approver, network]);
  const source = active?.source ?? generated.source;

  const checks = useRef(0);
  const checkService = useCallback(async () => {
    const check = ++checks.current;
    setStatus("checking");
    let failure = "";
    try {
      await getCapabilities(network);
    } catch (reason) {
      failure = message(reason);
    }
    if (check !== checks.current) return;
    setStatus(failure ? "offline" : "online");
    setServiceError(failure);
  }, [network]);
  useEffect(() => {
    void checkService();
  }, [checkService]);

  const contract = active?.contract;
  useEffect(() => {
    if (!contract) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function search() {
      if (!contract) return;
      try {
        const height = await tipHeight(network, controller.signal);
        const found = await findCoins(lib, network, contract, controller.signal);
        if (controller.signal.aborted) return;
        setTip(height);
        setCoins(found);
        setCoinError("");
      } catch (failure) {
        if (!controller.signal.aborted) setCoinError(message(failure));
      }
      if (!controller.signal.aborted) timer = setTimeout(() => void search(), 30_000);
    }
    void search();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [contract, network, refresh]);

  // Closing the tab loses the keys.
  useEffect(() => {
    if (!active || saved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [active, saved]);

  async function run(label: string, operation: () => Promise<void> | void) {
    setBusy(label);
    setError("");
    // Running the program and making proofs block the page, so show the label first.
    await new Promise((resolve) => setTimeout(resolve, 30));
    try {
      await operation();
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy("");
    }
  }

  function resetPayment() {
    setBuilt(undefined);
    setApproval(undefined);
    setFinished(undefined);
    setSent("");
    setError("");
  }

  function activate(next: Active) {
    resetPayment();
    setActive(next);
    setKeys(next.keys);
    setWaitBlocks(String(next.waitBlocks));
    setCoins(undefined);
    setRecovered("");
  }

  function create() {
    void run("Creating the contract", async () => {
      const info = await createContract(lib, network, source, keys, whole(recoveryBlocks, "Recovery delay", 65_535));
      const wait = example?.waitBlocks ?? (example?.fields.includes("waitBlocks") ? Number(fields.waitBlocks) : 0);
      const pays = Boolean(example?.fields.includes("recipient"));
      setRecipient(pays ? fields.recipient : "");
      setSaved(false);
      activate({
        info, network, source, keys, contract: info.contract, waitBlocks: wait,
        approver: Boolean(example?.approver), explicit: liquid && pays,
      });
    });
  }

  function startOver() {
    if (!saved && !window.confirm("Start over? Without a backup, you lose access to the coins in this contract.")) return;
    resetPayment();
    setActive(undefined);
    setKeys(randomKeys());
    setCoins(undefined);
    setSaved(false);
  }

  function download() {
    if (!active) return;
    const { info, ...backup } = active;
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `contract-${info.cmr.slice(0, 8)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setSaved(true);
  }

  function restore(file: File | undefined) {
    if (!file) return;
    void run("Opening the backup", async () => {
      const backup = readBackup(await file.text());
      if (backup.network !== network) throw new Error(`This backup is for ${DEMO_NETWORKS[backup.network].label}. Switch the network first.`);
      setSaved(true);
      activate({ ...backup, info: lib.open_contract({ contract: backup.contract }) });
    });
  }

  function assetName(id: string | null | undefined) {
    if (!liquid) return config.unit;
    return !id || id === LBTC ? config.unit : `units of ${shorten(id)}`;
  }
  const units = (value: number, id?: string | null) => `${value.toLocaleString("en-US")} ${assetName(id)}`;

  const wait = /^\d+$/.test(waitBlocks) ? Math.min(Number(waitBlocks), 65_535) : 0;
  const spendable = (coins ?? []).filter((coin) => blocksLeft(coin, wait, tip) === 0);
  const assets = [...new Set([LBTC, ...(coins ?? []).flatMap((coin) => coin.asset ?? [])])];

  function review() {
    if (!active) return;
    resetPayment();
    void run("Building the payment", () => {
      const payments = recipient
        ? [{ address: recipient, value: whole(amount, "Amount"), ...(liquid ? { asset } : {}) }]
        : [];
      setBuilt(lib.build({
        contract: active.contract, coins: spendable, payments, fee_rate: Number(feeRate),
        sequence: wait || undefined, explicit: active.explicit,
      }));
    });
  }

  const spend = useMemo<SpendInput | undefined>(() => active && built && {
    contract: active.contract,
    transaction: built.transaction,
    source: active.source,
    ...(active.approver
      ? { approvers: [active.keys.approver], approvals: approval ? [approval] : [] }
      : { witness }),
  }, [active, approval, built, witness]);
  const verdict = useMemo<Verdict | undefined>(() => {
    if (!spend) return undefined;
    try {
      return lib.evaluate(spend);
    } catch (failure) {
      return { accepted: false, reason: message(failure) };
    }
  }, [spend]);
  const needsApproval = Boolean(active?.approver && !approval);

  const delay = active && "blocks" in active.info.recovery_delay ? active.info.recovery_delay.blocks : 0;
  const recoverable = (coins ?? []).filter((coin) => blocksLeft(coin, delay, tip) === 0);
  const firstRecovery = coins?.length ? Math.min(...coins.map((coin) => blocksLeft(coin, delay, tip))) : undefined;

  const steps = [
    { title: "Create a contract", done: Boolean(active) },
    { title: "Fund it", done: Boolean(coins?.length) },
    { title: "Review a payment", done: Boolean(built) },
    { title: "Co-sign and send", done: Boolean(sent) },
  ];

  return <>
    <PolicyHeader network={network} busy={Boolean(busy)} status={status} onCheck={() => void checkService()} onNetworkChange={onNetworkChange} />
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2"><Pill tone="brand">{config.profile}</Pill><Pill>{config.label}</Pill></div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Spend {liquid ? "Liquid assets" : "bitcoin"} under your own rules</h1>
        <p className="max-w-3xl text-sm text-muted">Choose a program, fund the contract with test coins and send a payment. The service signs only what the program accepts.</p>
      </div>
      {serviceError && <Callout tone="danger">{serviceError} You need it to create contracts and to co-sign.</Callout>}
      {error && <Callout tone="danger">{error}</Callout>}
      {busy && <p role="status" className="text-sm text-brand">{busy}…</p>}
      <ol className="grid gap-3 sm:grid-cols-4" aria-label="Steps">
        {steps.map((step, index) => <li key={step.title} className="flex items-center gap-3 rounded-xl bg-surface p-4">
          <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${step.done ? "bg-success-tint text-success" : "bg-brand-tint text-brand"}`}>{step.done ? "✓" : index + 1}</span>
          <span className="text-sm font-medium">{step.title}</span>
        </li>)}
      </ol>

      <fieldset disabled={Boolean(busy)} className="min-w-0 space-y-6">
        <Section title="1. Program">
          {!active && <>
            <Field label="Program">
              <select className={inputClass} value={exampleId} onChange={(event) => {
                if (event.target.value === CUSTOM) setCustom(generated.source);
                setExampleId(event.target.value);
              }}>
                {examples.map(({ id, title }) => <option value={id} key={id}>{title}</option>)}
                <option value={CUSTOM}>Write your own</option>
              </select>
            </Field>
            <p className="text-sm text-muted">{example?.description ?? "Any SimplicityHL program with the standard jets. Changing an example below also starts your own program."}</p>
            {example && example.fields.length > 0 && <div className="grid gap-4 sm:grid-cols-2">
              {example.fields.map((name: FieldName) => <Field key={name} label={fieldLabel(name, network)}>
                <input className={inputClass} spellCheck={false} value={fields[name]} onChange={(event) => setFields({ ...fields, [name]: event.target.value.trim() })} />
              </Field>)}
            </div>}
            {generated.error && <Callout>{generated.error}</Callout>}
          </>}
          <Card>
            <CodeEditor label="Program" language="simplicityhl" height={320} value={source} readOnly={Boolean(active || busy)} jetNames={jetNames}
              onChange={(value) => { setCustom(value); setExampleId(CUSTOM); }} />
          </Card>
          {!active && <>
            <Field label={`Recovery delay in blocks (about ${config.blockTime} each)`}>
              <input className={inputClass} inputMode="numeric" value={recoveryBlocks} onChange={(event) => setRecoveryBlocks(event.target.value.trim())} />
            </Field>
            <p className="text-xs text-muted">After this delay, a recovery key can move the coins without the service. The demo creates all keys in this tab.</p>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className={buttonPrimary} disabled={status !== "online" || !source} onClick={create}>Create contract</button>
              <label className={`${buttonSecondary} cursor-pointer`}>Open a backup
                <input type="file" accept="application/json" className="sr-only" onChange={(event) => { restore(event.target.files?.[0]); event.target.value = ""; }} />
              </label>
            </div>
          </>}
          {active && <Card>
            <Pill tone="success">The service derives the same contract</Pill>
            <p className="text-xs text-muted">Address</p>
            <p className="break-all font-mono text-sm">{active.info.address}</p>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className={saved ? buttonSecondary : buttonPrimary} onClick={download}>{saved ? "Download the backup again" : "Download a backup"}</button>
              <a className="text-sm text-brand underline" href={config.faucet} target="_blank" rel="noopener noreferrer">Get test coins</a>
              <button type="button" className={buttonSecondary} onClick={startOver}>Start over</button>
            </div>
            <p className="text-xs text-muted">The backup holds the contract and its keys. Download it before you send coins, because closing this tab deletes them.</p>
            <details><summary className="cursor-pointer text-xs text-muted">Contract details</summary>
              <dl className="mt-3 space-y-2 break-all font-mono text-xs">
                <div><dt>Program commitment (CMR)</dt><dd>{active.info.cmr}</dd></div>
                <div><dt>Service key</dt><dd>{active.info.service_key}</dd></div>
                <div><dt>Descriptor</dt><dd>{active.info.descriptor}</dd></div>
              </dl>
            </details>
          </Card>}
        </Section>

        {active && <Section title="2. Coins">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">{coins === undefined ? "Looking for coins…" : coins.length ? `${coins.length} ${coins.length === 1 ? "coin" : "coins"}` : "No coins yet. The demo looks again every 30 seconds."}</p>
            <button type="button" className={buttonSecondary} onClick={() => setRefresh((count) => count + 1)}>Look again</button>
          </div>
          {coinError && <Callout tone="danger">{coinError}</Callout>}
          {coins?.map((coin) => {
            const left = blocksLeft(coin, wait, tip);
            return <div key={`${coin.txid}:${coin.vout}`} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-white p-3 text-sm">
              <span title={coin.asset}>{units(coin.value, coin.asset)}</span>
              <span className="text-xs text-muted">{left ? `Spendable in ${left} ${left === 1 ? "block" : "blocks"}` : coin.height ? "Confirmed" : "Unconfirmed"}</span>
            </div>;
          })}
        </Section>}

        {active && <Section title="3. Payment">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Recipient (empty to send everything back to the contract)">
              <input className={inputClass} spellCheck={false} value={recipient} onChange={(event) => { resetPayment(); setRecipient(event.target.value.trim()); }} />
            </Field>
            <Field label={liquid ? "Amount (smallest units)" : `Amount (${config.unit})`}>
              <input className={inputClass} inputMode="numeric" value={amount} onChange={(event) => { resetPayment(); setAmount(event.target.value.trim()); }} />
            </Field>
            {liquid && <Field label="Asset">
              <select className={inputClass} value={asset} onChange={(event) => { resetPayment(); setAsset(event.target.value); }}>
                {assets.map((id) => <option key={id} value={id}>{id === LBTC ? "L-BTC" : id}</option>)}
              </select>
            </Field>}
            <Field label="Fee rate (sat/vB)">
              <input className={inputClass} inputMode="decimal" value={feeRate} onChange={(event) => { resetPayment(); setFeeRate(event.target.value.trim()); }} />
            </Field>
            <Field label="Blocks that the coins must have rested">
              <input className={inputClass} inputMode="numeric" value={waitBlocks} onChange={(event) => { resetPayment(); setWaitBlocks(event.target.value.trim()); }} />
            </Field>
          </div>
          <button type="button" className={buttonPrimary} disabled={!spendable.length} onClick={review}>Review payment</button>
          {!spendable.length && Boolean(coins?.length) && <p className="text-xs text-muted">No coin has rested long enough.</p>}
          {built && <Card>
            <ul className="space-y-2 text-sm">
              {built.summary.outputs.filter(({ script }) => script).map((output, index) => <li key={index} className="rounded-lg border border-line p-3">
                <p className="font-medium">{units(output.value, output.asset)} {output.path ? "back to the contract" : "to the recipient"}</p>
                <p className="break-all font-mono text-xs text-muted">{output.address ?? output.script}</p>
              </li>)}
            </ul>
            <p className="text-sm">Fee: {units(built.summary.fee)}</p>
            <p className="break-all font-mono text-xs text-muted">Transaction {built.summary.txid}</p>
          </Card>}
        </Section>}

        {active && built && <Section title="4. Approve and send">
          {active.approver && <Card>
            <p className="text-sm">The program needs the second approver.</p>
            <button type="button" className={buttonSecondary} disabled={Boolean(approval)} onClick={() => void run("Approving", () => {
              setApproval(lib.approve({ contract: active.contract, transaction: built.transaction, secret_key: active.keys.approver }));
            })}>{approval ? "Approved" : "Approve as the second person"}</button>
          </Card>}
          {!active.approver && source.includes("witness::") && <CodeEditor label="Witness" language="json" height={140} value={witness} readOnly={Boolean(busy)} onChange={setWitness} />}
          {verdict && !needsApproval && (verdict.accepted
            ? <p className="text-sm text-success">The program accepts this payment.</p>
            : <Callout tone="danger">The program refuses this payment, so the service won&apos;t sign it.{verdict.reason.startsWith("policy rejected") ? "" : ` (${verdict.reason})`}</Callout>)}
          <button type="button" className={buttonPrimary} disabled={!verdict?.accepted || status !== "online" || Boolean(finished)} onClick={() => void run("Co-signing", async () => {
            if (spend) setFinished(await cosign(lib, network, spend, active.keys));
          })}>Sign with the service</button>
          {finished && <Card>
            <Pill tone="success">Both signatures are valid</Pill>
            <p className="break-all font-mono text-xs">{finished.txid}</p>
            <button type="button" className={buttonPrimary} disabled={Boolean(sent)} onClick={() => void run("Sending", async () => {
              setSent(await broadcast(network, finished.transaction_hex));
              setRefresh((count) => count + 1);
            })}>Send to {config.label}</button>
            {sent && <a className="block break-all text-sm text-brand underline" href={`${config.explorer}/tx/${sent}`} target="_blank" rel="noopener noreferrer">View the transaction</a>}
            <details><summary className="cursor-pointer text-xs text-muted">Transaction hex</summary><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-all text-xs">{finished.transaction_hex}</pre></details>
          </Card>}
        </Section>}

        {active && <details className={panelClass}>
          <summary className="cursor-pointer font-semibold">Recover without the service</summary>
          <div className="mt-4 space-y-4">
            <p className="text-sm text-muted">If the service stops signing, the recovery key moves the coins alone once they are {delay} blocks old. The program doesn&apos;t run.</p>
            {firstRecovery !== undefined && firstRecovery > 0 && <p className="text-sm">The first coin can be recovered in {firstRecovery} {firstRecovery === 1 ? "block" : "blocks"}.</p>}
            <Field label="Send everything to"><input className={inputClass} spellCheck={false} value={recoverTo} onChange={(event) => setRecoverTo(event.target.value.trim())} /></Field>
            <button type="button" className={buttonPrimary} disabled={!recoverable.length || !recoverTo} onClick={() => {
              if (!window.confirm(`Send ${recoverable.length === 1 ? "the coin" : `${recoverable.length} coins`} to ${recoverTo}?`)) return;
              void run("Recovering", async () => {
                const result = lib.recover({ contract: active.contract, coins: recoverable, recovery_seed: active.keys.recovery, to: recoverTo, fee_rate: Number(feeRate) });
                setRecovered(await broadcast(network, result.transaction_hex));
                setRefresh((count) => count + 1);
              });
            }}>Recover</button>
            {recovered && <a className="block break-all text-sm text-brand underline" href={`${config.explorer}/tx/${recovered}`} target="_blank" rel="noopener noreferrer">View the transaction</a>}
          </div>
        </details>}
      </fieldset>
    </main>
  </>;
}
