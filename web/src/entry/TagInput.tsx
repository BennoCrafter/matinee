import { createSignal, For } from "solid-js";
import { t } from "../lib/i18n";
import { Icon } from "../ui/Icon";

export function TagInput(props: { tags: string[]; onChange: (tags: string[]) => void }) {
  const [draft, setDraft] = createSignal("");
  let input!: HTMLInputElement;

  const add = (text = draft()) => {
    const fresh = text.split(",").map((s) => s.trim()).filter((s) => s && !props.tags.includes(s));
    setDraft("");
    input.value = ""; // the signal may have been empty all along and then changes nothing
    if (fresh.length) props.onChange([...props.tags, ...new Set(fresh)]);
  };

  return (
    <div class="labelled">
      <label for="tags">{t("Tags")}</label>
      <div class="input tags">
        <For each={props.tags}>
          {(tag) => (
            <button
              type="button"
              class="tag"
              aria-label={t("Remove tag {tag}", { tag })}
              onClick={() => {
                props.onChange(props.tags.filter((x) => x !== tag));
                input.focus();
              }}
            >
              {tag}
              <Icon name="close" />
            </button>
          )}
        </For>
        <input
          ref={input}
          id="tags"
          autocomplete="off"
          enterkeyhint="done"
          placeholder={props.tags.length ? "" : t("Separate with commas")}
          value={draft()}
          onInput={(e) => (e.currentTarget.value.includes(",") ? add(e.currentTarget.value) : setDraft(e.currentTarget.value))}
          onBlur={() => add()}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
            if (e.key === "Backspace" && !draft() && props.tags.length) props.onChange(props.tags.slice(0, -1));
          }}
        />
      </div>
    </div>
  );
}
