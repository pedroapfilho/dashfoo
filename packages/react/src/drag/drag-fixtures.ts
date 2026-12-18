import { tab } from "@dashfoo/core";

import { writeTransfer } from "./native-wire";

type Transfer = Pick<
  DataTransfer,
  "dropEffect" | "effectAllowed" | "getData" | "setData" | "types"
>;

const fakeTransfer = (): Transfer => {
  const data = new Map<string, string>();

  return {
    dropEffect: "none",
    effectAllowed: "all",
    getData: (type: string) => data.get(type) ?? "",
    setData: (type: string, value: string) => {
      data.set(type, value);
    },
    get types() {
      return [...data.keys()];
    },
  };
};

const fire = (
  target: Element,
  type: string,
  transfer: Transfer,
  init: { screenX?: number; screenY?: number } = {},
): Event => {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, ...init });
  Object.defineProperty(event, "dataTransfer", { value: transfer });
  target.dispatchEvent(event);

  return event;
};

const remoteTransfer = (): Transfer => {
  const transfer = fakeTransfer();
  writeTransfer(
    transfer,
    {
      appId: "other-app",
      documentId: ":r0:",
      dragId: "drag-1",
      group: "desk",
      id: "far",
      kind: "tab",
      origin: location.origin,
      scope: "origin",
    },
    tab("c", "Far", { id: "far" }),
  );

  return transfer;
};

export { fakeTransfer, fire, remoteTransfer };
