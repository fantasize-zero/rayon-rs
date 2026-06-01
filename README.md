# hash-wasm-rs

A WebAssembly library for handling parallel computing, built with Rust.

# Installation

```bash
pnpm i
```

# HTML Example usage

[Example handling parallel computing](./index.html)

# Vite Example usage

```bash
pnpm add vite-plugin-wasm
```

### vite.config.ts

```javascript
import { defineConfig } from "vite";
import wasm from "vite-plugin-wasm";

export default defineConfig(({ mode }) => ({
  plugins: [wasm()],
}));
```

# Development

```bash
# Serve the demo page
pnpm server
```

## LICENSE

[MIT](./LICENSE)
