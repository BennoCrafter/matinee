import { createSignal, For, Show } from "solid-js";
import { api } from "../lib/api";
import { known, t } from "../lib/i18n";
import { createLoad, useLoad } from "../lib/load";
import type { User } from "../lib/types";
import { me } from "../state/session";
import { ask } from "../ui/Ask";
import { Avatar } from "../ui/Avatar";
import { createBusy } from "../ui/buttons";
import { notify } from "../ui/Capsule";
import { Loaded } from "../ui/Loaded";

export function People() {
  const users = useLoad(createLoad(api.users));
  const [error, setError] = createSignal("");
  const { busy, run } = createBusy();

  const add = (form: HTMLFormElement) =>
    run(async () => {
      const values = new FormData(form);
      setError("");
      try {
        await api.addUser(String(values.get("name")).trim(), String(values.get("password")));
        form.reset();
        await users.reload();
      } catch (e) {
        setError((e as Error).message);
      }
    });

  const remove = async (user: User) => {
    const sure = await ask({
      title: t("Delete {name}?", { name: user.name }),
      text: t("This also deletes their whole diary. You can't undo it."),
      actions: [{ label: t("Delete person and diary"), value: "yes", danger: true }],
    });
    if (!sure) return;
    await api.deleteUser(user.id).catch((e: Error) => notify(e.message));
    await users.reload();
  };

  return (
    <>
      <section>
        <Loaded from={users}>
          {(list) => (
            <ul class="card rows people">
              <For each={list()}>
                {(user) => (
                  <li>
                    <Avatar person={user} />
                    <span>
                      <strong>{user.name}</strong>
                      <Show when={user.admin}>
                        <small class="muted">{t("Admin")}</small>
                      </Show>
                    </span>
                    <Show when={user.id !== me().id}>
                      <button type="button" class="button text danger" aria-label={t("Delete {name}", { name: user.name })} onClick={() => remove(user)}>
                        {t("Delete")}
                      </button>
                    </Show>
                  </li>
                )}
              </For>
            </ul>
          )}
        </Loaded>
      </section>
      <section>
        <h2>{t("Add a person")}</h2>
        <form
          class="stack"
          onSubmit={(e) => {
            e.preventDefault();
            add(e.currentTarget);
          }}
        >
          <label class="labelled">
            {t("Name")}
            <input class="input" name="name" required maxlength="40" autocomplete="off" />
          </label>
          <label class="labelled">
            {t("Password")}
            <input class="input" name="password" type="password" required minlength="8" autocomplete="new-password" />
            <small>{t("At least 8 characters. The person can change it later.")}</small>
          </label>
          <Show when={error()}>
            <p class="error" role="alert">
              {known(error())}
            </p>
          </Show>
          <button type="submit" class={["button", "quiet", { busy: busy() }]}>
            {t("Add")}
          </button>
        </form>
      </section>
    </>
  );
}
