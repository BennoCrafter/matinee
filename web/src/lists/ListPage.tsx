import { createSignal, Show } from "solid-js";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import { createLoad, useLoad } from "../lib/load";
import { back, navigate } from "../lib/router";
import { Icon } from "../ui/Icon";
import { Loaded } from "../ui/Loaded";
import { ListForm } from "./ListForm";
import { whose } from "./ListsPage";
import { PosterSize, TitleGrid } from "./TitleGrid";

export function ListPage(props: { id: number }) {
  const list = useLoad(createLoad(() => api.list(props.id)));
  const [editing, setEditing] = createSignal(false);
  return (
    <>
      <button type="button" class="button text" onClick={() => back("/lists")}>
        <Icon name="back" />
        {t("Lists")}
      </button>
      <Loaded from={list} waiting={<div class="skeleton rows" />}>
        {(data) => (
          <>
            <header class="page-top">
              <h1>{data().name}</h1>
              <Show when={data().mine}>
                <button type="button" class="round" aria-label={t("Edit list")} title={t("Edit list")} onClick={() => setEditing(true)}>
                  <Icon name="gear" />
                </button>
              </Show>
              <PosterSize />
            </header>
            <p class="muted">
              {whose(data())}
              <Show when={data().member && data().public}>{` · ${t("everyone can look at it")}`}</Show>
            </p>
            <TitleGrid
              place={String(props.id)}
              items={data().titles}
              empty={data().member ? t("Nothing on this list yet. Open a title and tap “Lists” to add it.") : t("Nothing on this list yet.")}
            />
            <ListForm open={editing()} list={data()} onClose={() => setEditing(false)} onSaved={() => list.reload()} onDeleted={() => navigate("/lists")} />
          </>
        )}
      </Loaded>
    </>
  );
}
