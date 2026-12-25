/** Contoh pemakaian: <Presence show={open} variant="rise">{isi}</Presence> */
import type { PresenceProps } from "./contract.js";

export const examplePresenceProps: Pick<PresenceProps, "show" | "variant"> = {
  show: true,
  variant: "rise",
};
