// Everything about AI in one place: what the household uses, for admins, and what each person wants from it.
import { onSettled, Show } from "solid-js";
import { api } from "../../lib/api";
import { createLoad, useLoad } from "../../lib/load";
import { me, meta } from "../../state/session";
import { Loaded } from "../../ui/Loaded";
import { Tokens } from "../Tokens";
import { ChatSettings } from "./ChatSettings";
import { Models } from "./Models";
import { Providers } from "./ProviderList";
import { Suggestions } from "./Suggestions";

export function AiSettings() {
  useLoad(meta);
  return (
    <Show when={me().admin} fallback={<Personal />}>
      <Household />
    </Show>
  );
}

function Personal() {
  return (
    <>
      <Suggestions />
      <ChatSettings />
      <Tokens />
    </>
  );
}

function Household() {
  const ai = useLoad(createLoad(api.ai));
  const refresh = () => Promise.all([ai.reload(), meta.reload()]); // meta: whether there is a chat at all
  onSettled(() => {
    const timer = setInterval(() => ai.data?.search.building && ai.reload(), 3000);
    return () => clearInterval(timer);
  });
  return (
    <>
      <Loaded from={ai} waiting={<div class="skeleton rows" />}>
        {(data) => (
          <>
            <Providers ai={data()} onSaved={refresh} />
            <Models ai={data()} onSaved={refresh} />
          </>
        )}
      </Loaded>
      {/* not before the part above has its height, or a link to one of these ends up somewhere else */}
      <Show when={ai.data || ai.error}>
        <Personal />
      </Show>
    </>
  );
}
