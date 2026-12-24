// On a title: which of my lists it is on.
import { Portal } from "@solidjs/web";
import { createSignal, For, Show } from "solid-js";
import { t } from "../lib/i18n";
import { useLoad } from "../lib/load";
import type { Card, List } from "../lib/types";
import { lists, putOnList } from "../state/actions";
import { Dialog } from "../ui/Dialog";
import { Icon } from "../ui/Icon";
import { Loaded } from "../ui/Loaded";
import { Switch } from "../ui/Switch";
import { ListForm } from "./ListForm";

export function ListsButton(props: { card: Card }) {
  const [open, setOpen] = createSignal(false);
  const [making, setMaking] = createSignal(false);
  const some = () => props.card.lists.length > 0;
  return (
    <>
      <button type="button" class={["button", "quiet", "list-button", { on: some() }]} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Icon name={some() ? "check" : "list"} />
        {t("Lists")}
      </button>
      {/* the header of the title page has its own colours */}
      <Portal>
        <Dialog open={open()} onClose={() => setOpen(false)} label={t("Lists")} class="list-form">
          <Show when={open()}>
            <h2>{t("Lists")}</h2>
            <Choices card={props.card} />
            <div class="ask-actions">
              <button type="button" class="button quiet" onClick={() => setMaking(true)}>
                <Icon name="plus" />
                {t("New list")}
              </button>
              <button type="button" class="button" onClick={() => setOpen(false)}>
                {t("Done")}
              </button>
            </div>
          </Show>
        </Dialog>
        <ListForm open={making()} onClose={() => setMaking(false)} onSaved={(list) => putOnList(list.id, props.card.id, true)} />
      </Portal>
    </>
  );
}

function Choices(props: { card: Card }) {
  useLoad(lists);
  const mine = (all: List[]) => all.filter((l) => l.member);
  return (
    <Loaded from={lists}>
      {(all) => (
        <Show when={mine(all()).length} fallback={<p class="muted">{t("You have no lists yet. A list can be just for you, or for several of you.")}</p>}>
          <For each={mine(all())}>{(list) => <Choice card={props.card} list={list} />}</For>
        </Show>
      )}
    </Loaded>
  );
}

function Choice(props: { card: Card; list: List }) {
  const [on, setOn] = createSignal(() => props.card.lists.includes(props.list.id));
  const change = async (next: boolean) => {
    setOn(next);
    if (!(await putOnList(props.list.id, props.card.id, next))) setOn(!next);
  };
  return <Switch label={props.list.name} on={on()} onChange={change} />;
}
