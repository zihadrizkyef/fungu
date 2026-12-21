# acp

Fungu: transport-agnostic ACP (Agent Client Protocol) JSON-RPC 2.0 client, lifted out of the opencode module so every ACP-speaking engine shares one implementation ([spec](../../../../docs/fungu/mesin-luar-agnostik.md), [qwen-cli](../../../../docs/fungu/qwen-cli.md)). Pure module: no IO, no process spawning, no engine names — the owner feeds stdout chunks in with `push` and supplies a `write` function, so the same client runs against a real process or a fake peer in tests.

- `AcpClient` / `AcpRpcError` / `ACP_METHOD_NOT_FOUND`: newline-delimited JSON-RPC 2.0 client for ACP stdio. Requests, notifications, agent->client requests (`onRequest`; unsupported methods are answered `-32601`), timeouts, and fail-fast after `close`.
- `AcpClientOptions`: the three transport hooks the owner supplies (`write`, `onNotification`, `onRequest`).
- `acpPromptBlocks` / `AcpPromptAttachment`: builds `session/prompt` content blocks — text, inline-data images as ACP image blocks, everything else as a text reference.
- `readAcpThoughtLevel` / `AcpThoughtLevelOption`: reads the effort select (category `thought_level`) out of `configOptions`; `null` when the active model has no effort control.

Invariants:

- This module must never mention a concrete engine (`opencode`, `qwen`, `claude`) and never branch per providerId; engine-specific protocol parts stay in the engine's own module (e.g. opencode child-session updates and `ACP_INITIALIZE_PARAMS` live in `shared/opencode`).
- `index.ts` and every file here are browser-safe (no node imports); spawning and stdio wiring belong to the engine modules.
