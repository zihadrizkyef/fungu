# chatgpt

Fungu: shared contract for ChatGPT as a model provider ([spec](../../../../docs/fungu/chatgpt-sebagai-model.md)). Constants (`CHATGPT_PROVIDER_ID`, API base URL, usage URL, efforts), status/model/error types and the `IChatGptService` RPC interface. Pure: no IO, no dependency. Tokens never appear in these types.

Entry point: `@zcode/shared/chatgpt`.
