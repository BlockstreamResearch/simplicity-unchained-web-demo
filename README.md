# Simplicity Unchained web demo

Create a [Simplicity Unchained](https://github.com/BlockstreamResearch/simplicity-unchained) contract in the browser, fund it with test coins and spend from it under a Simplicity policy. It runs on Bitcoin Testnet4 (`bitcoin-native`) and Liquid Testnet (`liquid-native`).

Keys are created in the browser tab and never leave it. The page finds coins through public Esplora servers and reaches the co-signing service through this app's own server.

## Run

You need Node.js 20.9 or newer, and a [co-signing service](https://github.com/BlockstreamResearch/simplicity-unchained/blob/master/service/README.md#start) with version 0.2.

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
| `services` | Coin search, service requests and example policies |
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
