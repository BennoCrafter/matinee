import { Show } from "solid-js";
import type { User } from "../lib/types";

/** Always next to the name, so it says nothing itself. */
export function Avatar(props: { person: Pick<User, "id" | "name" | "picture">; large?: boolean }) {
  return (
    <span class={["avatar", { large: !!props.large }]} data-tone={props.person.id % 4} aria-hidden="true">
      <Show when={props.person.picture} fallback={[...props.person.name][0]?.toUpperCase()}>
        {(src) => <img src={src()} alt="" />}
      </Show>
    </span>
  );
}
