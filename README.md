# Simplicity Unchained web demo

Create a [Simplicity Unchained](https://github.com/BlockstreamResearch/simplicity-unchained) contract in the browser, fund it with test coins and spend from it under the rules of a SimplicityHL program. It runs on Bitcoin Testnet4 (`bitcoin-native`) and Liquid Testnet (`liquid-native`).

Keys are created in the browser tab and never leave it. The page finds coins through public Esplora servers and reaches the co-signing service through this app's own server.

## Run

You need Docker and Node.js 20.9 or newer.

Start the [co-signing service](https://github.com/BlockstreamResearch/simplicity-unchained/blob/master/service/README.md) from its [published image](https://github.com/BlockstreamResearch/simplicity-unchained/releases/tag/v0.2.1), with a new key:

```bash
cat > service.toml <<EOF
[service]
port = 30431
private_key = "$(openssl rand -hex 32)"
bitcoin_network = "testnet4"
liquid_network = "liquidtestnet"
EOF

docker run --rm --platform linux/amd64 -p 127.0.0.1:30431:30431 \
  --mount type=bind,src="$PWD/service.toml",dst=/app/config.toml,readonly \
  ghcr.io/blockstreamresearch/simplicity-unchained:v0.2.1
```

Keep `service.toml`. Contracts depend on its key, and without it you can only recover their coins.

In another terminal, start the demo:

```bash
corepack enable
pnpm install --frozen-lockfile
NEXT_PUBLIC_SIMPLICITY_SERVICE_URL=http://127.0.0.1:30431 pnpm dev
```

Open <http://localhost:3000>. See [DEPLOYMENT.md](DEPLOYMENT.md) to run it on a server.

## Develop

| Directory | Contents |
| --- | --- |
| `app`, `components` | Pages and the demo's interface |
| `services` | Coin search, service requests and example programs |
| `simplicity-lib` | The [Rust SDK](https://github.com/BlockstreamResearch/simplicity-unchained/blob/master/client/README.md) compiled to WebAssembly |

`simplicity-lib/pkg` is the built package. After a change to `simplicity-lib` or the SDK, build it again with Rust, [wasm-pack](https://github.com/wasm-bindgen/wasm-pack) and a `clang` that supports WebAssembly. The SDK must be next to this repository, in `../simplicity-unchained`:

```bash
pnpm build:wasm
```

On macOS, Apple's `clang` can't do this. Use LLVM from Homebrew:

```bash
CC_wasm32_unknown_unknown="$(brew --prefix llvm)/bin/clang" \
AR_wasm32_unknown_unknown="$(brew --prefix llvm)/bin/llvm-ar" pnpm build:wasm
```

Check your changes:

```bash
pnpm lint
pnpm test
```
