import type { JSX } from "@solidjs/web";
import { createEffect, Errored } from "solid-js";
import { reloadShown } from "../lib/load";
import { Failed } from "./Failed";

/** Keeps an error in one part of a page there: the rest stays usable, and this part can be tried again. */
export function Safe(props: { children: JSX.Element }) {
  return (
    <Errored fallback={(error, reset) => <Broken error={error} retry={() => reloadShown().then(reset)} />}>
      {props.children}
    </Errored>
  );
}

function Broken(props: { error: () => unknown; retry: () => void }) {
  createEffect(
    () => props.error(),
    (e) => console.error(e),
  );
  return <Failed error="Something went wrong" retry={props.retry} />;
}
