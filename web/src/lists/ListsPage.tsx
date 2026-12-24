import { createSignal, For, Show } from "solid-js";
import { t } from "../lib/i18n";
import { useLoad } from "../lib/load";
import { navigate } from "../lib/router";
import type { List } from "../lib/types";
import { lists, watchlist } from "../state/actions";
import { Icon } from "../ui/Icon";
import { Loaded } from "../ui/Loaded";
import { imageUrl } from "../ui/Poster";
import { ListForm } from "./ListForm";
import { PosterSize, TitleGrid } from "./TitleGrid";

export function ListsPage() {
  useLoad(lists);
  useLoad(watchlist);
  const [making, setMaking] = createSignal(false);
  return (
    <>
      <header class="page-top">
        <h1>{t("Lists")}</h1>
      </header>
      <Loaded from={lists} waiting={<div class="skeleton list-tiles" />}>
        {(all) => (
          <ul class="list-tiles">
            <For each={all()}>{(list) => <Tile list={list} />}</For>
            <li>
              <button type="button" class="list-tile new" onClick={() => setMaking(true)}>
                <Icon name="plus" />
                <strong>{t("New list")}</strong>
              </button>
            </li>
          </ul>
        )}
      </Loaded>
      <header class="page-top">
        <h2>{t("Watchlist")}</h2>
        <PosterSize />
      </header>
      <Loaded from={watchlist} waiting={<div class="skeleton rows" />}>
        {(all) => <TitleGrid place="watchlist" items={all()} empty={t("Your watchlist is empty. Search for a title and tap the bookmark.")} />}
      </Loaded>
      <ListForm open={making()} onClose={() => setMaking(false)} onSaved={(list) => navigate(`/lists/${list.id}`)} />
    </>
  );
}

function Tile(props: { list: List }) {
  return (
    <li>
      <a class="list-tile" data-tone={props.list.id % 4} href={`/lists/${props.list.id}`}>
        <span class="list-posters" aria-hidden="true">
          <For each={props.list.posters}>{(path) => <img src={imageUrl("w185", path)} alt="" />}</For>
        </span>
        <strong>{props.list.name}</strong>
        <small>
          <Show when={props.list.count !== 1} fallback={t("1 title")}>
            {t("{n} titles", { n: props.list.count })}
          </Show>
          {" · "}
          {whose(props.list)}
        </small>
      </a>
    </li>
  );
}

/** Who is on a list, told to the person looking at it. */
export function whose(list: List) {
  if (!list.member) return t("by {name}", { name: list.people[0].name });
  if (list.people.length === 1) return t("just you");
  return list.people.map((p) => p.name).join(", ");
}
