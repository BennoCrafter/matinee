import { createSignal, For, Show, snapshot, untrack } from "solid-js";
import { api } from "../lib/api";
import { known, t } from "../lib/i18n";
import { createLoad, useLoad } from "../lib/load";
import type { List } from "../lib/types";
import { me } from "../state/session";
import { ask } from "../ui/Ask";
import { createBusy } from "../ui/buttons";
import { Dialog } from "../ui/Dialog";
import { Switch } from "../ui/Switch";

type Props = {
  open: boolean;
  /** Without one it makes a new list. */
  list?: List;
  onClose: () => void;
  onSaved: (list: List) => void;
  onDeleted?: () => void;
};

export function ListForm(props: Props) {
  const title = () => (props.list ? t("Edit list") : t("New list"));
  return (
    <Dialog open={props.open} onClose={props.onClose} label={title()} class="list-form">
      <Show when={props.open}>
        <h2>{title()}</h2>
        <Fields {...props} />
      </Show>
    </Dialog>
  );
}

function Fields(props: Props) {
  const users = useLoad(createLoad(api.users));
  const others = () => users.data?.filter((u) => u.id !== me().id) ?? [];
  const before = untrack(() => props.list && snapshot(props.list)); // a reload meanwhile must not change what is typed
  const [name, setName] = createSignal(before?.name ?? "");
  const [members, setMembers] = createSignal(before?.people.map((p) => p.id) ?? []);
  const [open, setOpen] = createSignal(before?.public ?? false);
  const [error, setError] = createSignal("");
  const { busy, run } = createBusy();

  const act = (action: () => Promise<void>) =>
    run(async () => {
      setError("");
      try {
        await action();
      } catch (e) {
        setError((e as Error).message);
      }
    });

  const save = () =>
    act(async () => {
      const list = await api.saveList(before?.id, { name: name().trim(), members: members(), public: open() });
      props.onClose();
      props.onSaved(list);
    });

  const remove = () =>
    act(async () => {
      const list = before as List;
      const text = list.people.length > 1 ? t("It will be gone for everyone on it. The titles stay in your diaries.") : t("The titles stay in your diary.");
      if (list.count && !(await ask({ title: t("Delete {name}?", { name: list.name }), text, actions: [{ label: t("Delete list"), value: "yes", danger: true }] }))) return;
      await api.deleteList(list.id);
      props.onClose();
      props.onDeleted?.();
    });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <label class="labelled">
        {t("Name")}
        <input class="input" name="name" required maxlength="60" autocomplete="off" value={name()} onInput={(e) => setName(e.currentTarget.value)} />
      </label>
      <Show when={others().length}>
        <fieldset>
          <legend class="muted">{t("Who can add and remove titles, besides you")}</legend>
          <For each={others()}>
            {(user) => <Switch label={user.name} on={members().includes(user.id)} onChange={(on) => setMembers((m) => (on ? [...m, user.id] : m.filter((x) => x !== user.id)))} />}
          </For>
        </fieldset>
        <Switch label={t("Show it to everyone")} hint={t("The others here can look at it, but not change it.")} on={open()} onChange={setOpen} />
      </Show>
      <Show when={error()}>
        <p class="error" role="alert">
          {known(error())}
        </p>
      </Show>
      <div class="ask-actions">
        <button type="submit" class={["button", { busy: busy() }]}>
          {t("Save")}
        </button>
        <button type="button" class="button quiet" onClick={() => props.onClose()}>
          {t("Cancel")}
        </button>
        <Show when={props.list}>
          <button type="button" class="button text danger" onClick={remove}>
            {t("Delete list")}
          </button>
        </Show>
      </div>
    </form>
  );
}
