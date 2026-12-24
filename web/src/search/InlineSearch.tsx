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
    // Safari doesn't focus a clicked link or button but the page around it: that is no leaving either
    const outside = ({ target, type }: Event) => {
      const inside = box.contains(target as Node) || (type === "focusin" && (target as Node).contains(box));
      if (!inside) setOpen(false);
    };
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
