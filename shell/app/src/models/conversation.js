import T from "@lightstart/light/types";
import { defineModel } from "@lightstart/light/model";

const conversation = defineModel("conversation", {
  $store: "device",
  number: T.string({ defaultValue: "" }),
  last: T.string({ defaultValue: "" }),
  at: T.number({ defaultValue: 0 }),
  unread: T.number({ defaultValue: 0 }),
});

/** A text conversation, by the other side's number (its id); read only. @typedef {import("@lightstart/light/model").ModelRow<typeof conversation>} ConversationRow */

export default conversation;
