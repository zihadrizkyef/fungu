import type { ChatGptUiState } from "./contract.js";

export const chatGptUiStateExample: ChatGptUiState = {
  available: true,
  status: { state: "signed-out" },
  models: null,
  tone: "neutral",
  checking: false,
  saving: false,
  loginPending: false,
  failure: null,
  revocationUnconfirmed: false,
  isModelVisible: () => true,
  setModelVisible: async () => {},
  refresh: async () => {},
  login: async () => false,
  cancelLogin: () => {},
  logout: async () => {},
};
