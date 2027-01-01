# chatgpt-service

Fungu: the only owner of the Sign in with ChatGPT tokens ([spec](../../../../docs/fungu/chatgpt-sebagai-model.md)). Desktop local Host only.

`createChatGptService(deps)` returns two separate objects:

- `service` (`IChatGptService`, channel `chatgpt-service`): status, login, logout, model list. It has exactly the interface methods, because every property of a registered service is callable over RPC. No method returns a token.
- `requestAuthResolver` (`HostRequestAuthResolver`): handed to the agent service only; returns the access token for one model request. Never register it as a channel.

Invariants:

- Only this module reads or writes `chatgpt-auth.json` (encrypted whole file, mode 0600, `withFileLock`, atomic write) and calls the token endpoint. The file is re-read inside the lock, so several Hosts refresh once.
- All tokens of one response are replaced in one write. Terminal refresh errors delete the tokens and set `reauthRequired`; network/5xx errors keep them.
- No network call while the file lock is held by sign-out: tokens are removed inside the lock and revoked outside it.
- Sign-out replaces `signOutId`; a login begun before it (in any process) is discarded instead of saved, and its issued token is revoked.
- Tokens, authorization codes and authorize URLs are never logged. The access token is sent only to `https://api.openai.com/v1`.
- Endpoints are constants; tests inject `fetch`.
