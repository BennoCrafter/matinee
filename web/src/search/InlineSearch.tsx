// The search on Start: a real field with its results right below, nothing opens over the page.
import { createSignal, onSettled, Show } from "solid-js";
import { createSearch } from "./search";
import { SearchField } from "./SearchField";
import { SearchHits } from "./SearchHits";

export function InlineSearch() {
  const search = createSearch();
  const [open, setOpen] = createSignal(false);
  let box!: HTMLDivElement;

  const close = () => {
    setOpen(false);
    search.type("");
  };

  onSettled(() => {
    // not focusout: Safari doesn't focus a tapped button, so a tap inside would look like leaving
    const outside = (e: Event) => !box.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  });

  return (
    <div
      ref={box}
      class="inline-search"
      role="search"
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open()) return;
        close();
        (document.activeElement as HTMLElement | null)?.blur();
      }}
      onInput={() => setOpen(true)}
    >
      <SearchField search={search} id="search-start" onFocus={() => setOpen(true)} onLeave={close} />
      <Show when={open()}>
        <div class="panel">
          <SearchHits search={search} id="search-start" onLeave={close} />
        </div>
      </Show>
    </div>
  );
}
