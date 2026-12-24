import type { Kind, Listed } from "../lib/types";

export type Filters = { kind: Kind | null; now: boolean; shared: boolean };
export const noFilters: Filters = { kind: null, now: false, shared: false };

export const filterList = (items: Listed[], f: Filters) =>
  items.filter((i) => (!f.kind || i.title.kind === f.kind) && (!f.now || i.title.watch?.mine) && (!f.shared || i.shared));
