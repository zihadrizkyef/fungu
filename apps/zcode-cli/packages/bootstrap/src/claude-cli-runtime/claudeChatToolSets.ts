/** Read-only tools, used for `ToolCallStarted.readOnly`. */
export const READ_ONLY_TOOLS = new Set(["Read", "Grep", "Glob", "WebFetch", "WebSearch", "LS"]);

/** Interrupt/allow option ids from the v4 permission dialog that mean "allow". */
export const ALLOW_OPTION_IDS = new Set([
  "allow",
  "allowOnce",
  "allowAlways",
  "allowSession",
  "fullAccess",
  // Card "allow and switch to Guarded": izin ditambah ganti mode sesi.
  "allowAndSwitchGuarded",
]);
