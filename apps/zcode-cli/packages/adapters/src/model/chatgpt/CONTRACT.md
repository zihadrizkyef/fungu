# chatgpt-adapter

Fungu: the ChatGPT provider inside the CLI runtime ([spec](../../../../../../../../docs/fungu/chatgpt-sebagai-model.md)).

- `createChatGptFetch(baseFetch)` is the last layer before the network: fixed endpoint, three headers, body whitelist, forced streaming, error mapping.
- `createChatGptRequestAuthRefresh(refresh)` asks the desktop Host for the access token; without a Host it fails with `desktopOnly`.
- `ChatGptRequestError` is shaped like `ProviderBusinessError` so `providerCode` reaches the UI unchanged.

Invariants:

- The access token is only sent to `https://api.openai.com/v1/responses` and is never logged or put into an error.
- HTTP 429 is never stored in `statusCode`/`responseStatus`, otherwise an exhausted quota would be retried.
