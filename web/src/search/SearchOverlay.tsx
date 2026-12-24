// Search on every other page; on a phone it fills the screen.
import { onSettled, Show } from "solid-js";
import { t } from "../lib/i18n";
import { home } from "../state/actions";
import { Dialog } from "../ui/Dialog";
import { Icon } from "../ui/Icon";
import { createSearch, overlay, setOverlay } from "./search";
import { SearchField } from "./SearchField";
import { SearchHits } from "./SearchHits";

const close = () => setOverlay(false);

export function SearchOverlay() {
  return (
    <Dialog open={overlay()} onClose={close} label={t("Search")} class="overlay">
      <Show when={overlay()}>
        <Content />
      </Show>
    </Dialog>
  );
}

function Content() {
  const search = createSearch();
  onSettled(() => void home.reload());
  return (
    <div role="search">
      <div class="overlay-top">
        <SearchField search={search} id="search-overlay" autofocus onLeave={close} />
        <button type="button" class="round" aria-label={t("Close")} onClick={close}>
          <Icon name="close" />
        </button>
      </div>
      <SearchHits search={search} id="search-overlay" onLeave={close} />
    </div>
  );
}
