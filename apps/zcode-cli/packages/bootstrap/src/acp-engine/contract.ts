/**
 * Public contract of the generic ACP engine layer inside zcode-cli
 * (docs/fungu/mesin-luar-agnostik.md, docs/fungu/qwen-cli.md): stream/turn/tool shapes shared
 * by every external engine that speaks ACP. Engine differences travel through the port hooks
 * (`toolInfo`, `mapTool`, `isPlaceholderTitle`; Q3b adds the full `AcpEngineDescriptor`);
 * no engine name and no provider branch may appear in this module.
 */
export type { AcpActiveTurn, AcpToolRecord } from "./acpTurn.js";
export type { AcpToolInfo } from "./toolInfo.js";
export type { AcpStreamPort, AcpToolMapping } from "./acpStream.js";
