// Suggestions for tonight. With a language model on the server you can also say what you feel like.
import { createSignal, For, Match, Show, Switch } from "solid-js";
import { api } from "../lib/api";
import { runtimeText } from "../lib/format";
import { known, t } from "../lib/i18n";
import type { Suggestion, Reason } from "../lib/types";
import { meta, settings } from "../state/session";
import { Icon } from "../ui/Icon";
import { Failed } from "../ui/Loaded";
import { OfferBadge } from "../ui/OfferBadge";
import { Poster, TitleLink } from "../ui/Poster";

type Wish = { text: string; picks: Suggestion[] | null; error: string };

// kept while you look at one of the titles: the model takes up to a minute
const [wish, setWish] = createSignal<Wish | null>(null);
let request = new AbortController();

async function ask(text: string) {
  request.abort();
  const { signal } = (request = new AbortController());
  setWish({ text, picks: null, error: "" });
  const answer = await api.tonight(text, signal).then(
    (picks) => ({ text, picks, error: "" }),
    (e: Error) => ({ text, picks: null, error: e.message }),
  );
  if (!signal.aborted) setWish(answer);
}

function leave() {
  request.abort();
  setWish(null);
}

export function Tonight(props: { picks: Suggestion[] }) {
  const askable = () => !!meta.data?.llm && settings().ai !== false;
  return (
    <Show when={props.picks.length || askable()}>
      <section>
        <h2>{t("Tonight")}</h2>
        <Show when={askable()} fallback={<Picks picks={props.picks} />}>
          <WishField />
          <Switch fallback={<Picks picks={props.picks} />}>
            <Match when={wish()?.error}>
              {(error) => (
                <>
                  <Failed error={error()} retry={() => ask(wish()?.text ?? "")} />
                  <Leave />
                </>
              )}
            </Match>
            <Match when={wish()?.picks}>
              {(picks) => (
                <>
                  <p class="wish-for" role="status">
                    {picks().length ? t("For “{wish}”", { wish: wish()?.text ?? "" }) : t("Nothing fits this wish. Try it with other words.")}
                  </p>
                  <Picks picks={picks()} />
                  <Leave />
                </>
              )}
            </Match>
            <Match when={wish()}>
              <div class="wishing">
                <p role="status">{t("Choosing… this can take a minute.")}</p>
                <button type="button" class="button text" onClick={leave}>
                  {t("Cancel")}
                </button>
              </div>
            </Match>
          </Switch>
        </Show>
      </section>
    </Show>
  );
}

function Leave() {
  return (
    <button type="button" class="button text" onClick={leave}>
      <Icon name="back" />
      {t("Back to the usual suggestions")}
    </button>
  );
}

function WishField() {
  return (
    <form
      class="wish"
      onSubmit={(e) => {
        e.preventDefault();
        const text = String(new FormData(e.currentTarget).get("wish")).trim();
        if (text) ask(text);
      }}
    >
      <label class="labelled">
        {t("What do you feel like?")}
        <input class="input" name="wish" maxlength="200" autocomplete="off" enterkeyhint="go" placeholder={t("Something funny under 100 minutes")} />
      </label>
      <button type="submit" class="button quiet">
        {t("Suggest")}
      </button>
    </form>
  );
}

function Picks(props: { picks: Suggestion[] }) {
  return (
    <ul class="tonight">
      <For each={props.picks}>{(pick) => <PickRow pick={pick} />}</For>
    </ul>
  );
}

function reasonText(reason: Reason) {
  if (reason.type === "text") return reason.text;
  if (reason.type === "liked") return t("Because you liked {title}", { title: reason.title });
  return reason.type === "shared" ? t("On your shared list") : t("On your watchlist");
}

function PickRow(props: { pick: Suggestion }) {
  const card = () => props.pick.title;
  const facts = () => {
    const { runtime, watch } = card();
    return [runtime && runtimeText(runtime), watch?.mine && known(watch.label)].filter(Boolean).join(" · ");
  };
  return (
    <li>
      <TitleLink card={card()}>
        <Poster card={card()} size="w185">
          <OfferBadge card={card()} />
        </Poster>
        <span>
          <strong>{card().title}</strong>
          <span class="muted small">{reasonText(props.pick.reason)}</span>
          <span class="muted small">{facts()}</span>
        </span>
      </TitleLink>
    </li>
  );
}
