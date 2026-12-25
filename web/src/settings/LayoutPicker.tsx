// The three title pages in miniature, with a title of one's own.
import { For, Show } from "solid-js";
import { api } from "../lib/api";
import { cardLine } from "../lib/format";
import { t } from "../lib/i18n";
import { createLoad, useLoad } from "../lib/load";
import type { Settings, Title } from "../lib/types";
import { changeSettings, settings } from "../state/session";
import { Icon } from "../ui/Icon";
import { imageUrl } from "../ui/Poster";
import { Part } from "./Part";

type Layout = Settings["detail"];

const LAYOUTS: { value: Layout; label: () => string; about: () => string }[] = [
  { value: "poster", label: () => t("Poster"), about: () => t("A large poster in the middle.") },
  { value: "stage", label: () => t("Wide picture"), about: () => t("A wide scene at the top, then the plot.") },
  { value: "compact", label: () => t("Compact"), about: () => t("A small poster next to the title, with your entries first.") },
];

/** Something from the own list or diary, with a poster and a wide picture if there is one. */
async function pickSample() {
  const listed = (await api.watchlist()).map((x) => x.title);
  const cards = listed.length ? listed : (await api.home()).recent.map((x) => x.title);
  const card = cards.find((c) => c.poster);
  return card ? api.title(card.id) : null;
}

export function LayoutPicker() {
  const sample = useLoad(createLoad(pickSample));
  return (
    <Part id="titlepage">
      <h2>{t("Title page")}</h2>
      <div class="layouts" role="radiogroup" aria-label={t("Title page")}>
        <For each={LAYOUTS}>
          {(layout) => (
            <label class="choice">
              <input type="radio" name="detail" checked={settings().detail === layout.value} onChange={() => changeSettings({ detail: layout.value })} />
              <Mock layout={layout.value} title={sample.data} />
              <span class="choice-name">
                <span>
                  {layout.label()}
                  <small class="muted">{layout.about()}</small>
                </span>
                <Icon name="check" />
              </span>
            </label>
          )}
        </For>
      </div>
    </Part>
  );
}

function Mock(props: { layout: Layout; title: Title | null }) {
  const poster = () => props.title?.poster;
  const scene = () => (props.layout === "stage" ? (props.title?.backdrop ?? poster()) : poster());
  return (
    <span class={["mock", `mock-${props.layout}`]} aria-hidden="true">
      <Show when={poster()}>{(path) => <img class="mock-glow" src={imageUrl("w185", path())} alt="" />}</Show>
      <span class="mock-picture">
        <Show when={scene()}>{(path) => <img src={imageUrl(props.layout === "stage" ? "w1280" : "w500", path())} alt="" />}</Show>
      </span>
      <span class="mock-title">
        <b>{props.title?.title ?? t("Your next film")}</b>
        <small>{props.title ? cardLine(props.title) : ""}</small>
      </span>
      <span class="mock-buttons">
        <i>
          <Icon name="plus" />
          {t("Log")}
        </i>
        <i>
          <Icon name="save" />
        </i>
        <i>
          <Icon name="list" />
        </i>
      </span>
      <span class="mock-watch">
        <b>{t("Where to watch")}</b>
        <i />
      </span>
      <Show when={props.layout === "compact"}>
        <span class="mock-diary">
          <b>{t("Your entries")}</b>
          <i>★★★★☆</i>
        </span>
      </Show>
      <span class="mock-plot">
        <b>{t("Story")}</b>
        <span>{props.title?.overview}</span>
      </span>
    </span>
  );
}
