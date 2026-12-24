import { Show } from "solid-js";
import { t } from "../lib/i18n";
import { navigate } from "../lib/router";
import { previews } from "../state/preview";
import { Icon } from "../ui/Icon";
import type { Search } from "./search";

const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
/** How a shortcut with Cmd or Ctrl is written here. */
export const keys = (letter: string) => (isMac ? `⌘${letter}` : `Ctrl ${letter}`);

export function SearchField(props: { search: Search; id: string; autofocus?: boolean; onFocus?: () => void; onLeave: () => void }) {
  let input!: HTMLInputElement;

  const onKeyDown = (e: KeyboardEvent) => {
    const first = props.search.found()?.cards[0];
    if (e.key === "Enter" && first && !props.search.waiting()) {
      previews.set(first.id, first);
      props.onLeave();
      navigate(`/title/${first.id}`);
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      document.querySelector<HTMLElement>(`#${props.id}-hits a`)?.focus();
    }
  };

  return (
    <div class="field-search">
      <Icon name="search" />
      <input
        ref={input}
        id={props.id}
        type="search"
        enterkeyhint="search"
        autocomplete="off"
        spellcheck={false}
        autofocus={props.autofocus}
        placeholder={t("What did you watch?")}
        aria-label={t("Search films and shows")}
        aria-controls={`${props.id}-hits`}
        value={props.search.text()}
        onInput={(e) => props.search.type(e.currentTarget.value)}
        onFocus={() => props.onFocus?.()}
        onKeyDown={onKeyDown}
      />
      <Show when={props.search.text()} fallback={<kbd>{keys("K")}</kbd>}>
        <button
          type="button"
          class="round"
          aria-label={t("Clear search")}
          onClick={() => {
            props.search.type("");
            input.focus();
          }}
        >
          <Icon name="close" />
        </button>
      </Show>
    </div>
  );
}
