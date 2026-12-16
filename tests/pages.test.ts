import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import DocsPage from "../app/docs/page";
import ExtensionsPage from "../app/docs/extensions/page";
import LandingPage from "../app/page";
import { PolicyHeader } from "../components/PolicyHeader";
import { exampleConfig, runCommand } from "../components/QuickSetup";
import { VAULT_SCENARIOS } from "../services/vaultExample";

test("pages link to each other and don't mention the old profiles", () => {
  const pages = [LandingPage, DocsPage, ExtensionsPage].map((page) => renderToStaticMarkup(createElement(page)));
  assert.equal((pages[0].match(/href="\/demo"/g) ?? []).length, 3);
  assert.match(pages[0], /href="\/docs\?network=liquidtestnet#jets"/);
  assert.match(pages[0], /href="\/docs\/extensions"/);
  assert.match(pages[1], /id="jets"/);
  for (const html of pages) assert.doesNotMatch(html, /policy-v1|oracle|approval_hash|tx_fee|recovery script/i);
  // SimplicityHL's documentation says "program". Only the SDK and the API say "policy".
  const text = pages.join("").replace("The SDK and the service&#x27;s API call a compiled program a policy.", "").replace(/<[^>]*>/g, " ");
  assert.doesNotMatch(text, /polic(y|ies)/i);
});

test("the vault example starts with an accepted withdrawal", () => {
  const section = renderToStaticMarkup(createElement(LandingPage)).match(/<section id="beyond-script"[\s\S]*?<\/section>/)?.[0] ?? "";
  assert.match(section, /Co-signed\.<\/strong> 50,000 sats leave; 950,000 stay in the vault\./);
  assert.equal((section.match(/aria-pressed=/g) ?? []).length, VAULT_SCENARIOS.length);
  assert.doesNotMatch(section, /bg-danger\/25/);
});

test("the header shows both networks and the service's state", () => {
  const html = renderToStaticMarkup(createElement(PolicyHeader, {
    network: "testnet4", busy: false, status: "online", onNetworkChange: () => {}, onCheck: () => {},
  }));
  assert.match(html, /value="testnet4" selected="">Bitcoin Testnet4/);
  assert.match(html, /value="liquidtestnet">Liquid Testnet/);
  assert.match(html, /Service online/);
  assert.match(html, /testnet4\/faucet/);
});

test("the Docker command mounts the configuration read-only", () => {
  const result = spawnSync("sh", ["-eu"], { input: `PWD='/tmp/my config'\ndocker() { printf '%s\\n' "$@"; }\n${runCommand}`, encoding: "utf8" });
  const args = result.stdout.trim().split("\n");
  assert.equal(args[args.indexOf("--mount") + 1], "type=bind,src=/tmp/my config/config.toml,dst=/app/config.toml,readonly");
  const image = args.at(-1)!;
  assert.match(image, /^ghcr\.io\/blockstreamresearch\/simplicity-unchained:v[\d.]+$/);
  for (const file of ["README.md", "DEPLOYMENT.md"]) {
    assert.deepEqual([...new Set(readFileSync(file, "utf8").match(/ghcr\.io\S+/g))], [image], file);
  }
  assert.match(exampleConfig, /^bitcoin_network = "testnet4"\nliquid_network = "liquidtestnet"$/m);
});
