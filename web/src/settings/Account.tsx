import { createSignal, Show } from "solid-js";
import { api } from "../lib/api";
import { known, t } from "../lib/i18n";
import { me, signOut } from "../state/session";
import { createBusy } from "../ui/buttons";

export function Account() {
  const [result, setResult] = createSignal<{ error: string } | null>(null);
  const { busy, run } = createBusy();

  const change = (form: HTMLFormElement) =>
    run(async () => {
      const values = new FormData(form);
      try {
        await api.password(String(values.get("old")), String(values.get("new")));
        form.reset();
        setResult({ error: "" });
      } catch (e) {
        setResult({ error: (e as Error).message });
      }
    });

  return (
    <>
      <section>
        <p>{t("Signed in as {name}", { name: me().name })}</p>
        <button type="button" class="button quiet" onClick={signOut}>
          {t("Sign out")}
        </button>
      </section>
      <section>
        <h2>{t("Change password")}</h2>
        <form
          class="stack"
          onSubmit={(e) => {
            e.preventDefault();
            change(e.currentTarget);
          }}
        >
          <input type="text" name="username" autocomplete="username" value={me().name} hidden />
          <label class="labelled">
            {t("Current password")}
            <input class="input" name="old" type="password" required autocomplete="current-password" />
          </label>
          <label class="labelled">
            {t("New password")}
            <input class="input" name="new" type="password" required minlength="8" autocomplete="new-password" />
            <small>{t("At least 8 characters. Your other devices have to sign in again.")}</small>
          </label>
          <Show when={result()}>
            {(r) => (
              <p role="status" class={{ error: !!r().error }}>
                {r().error ? known(r().error) : t("Password changed")}
              </p>
            )}
          </Show>
          <button type="submit" class={["button", "quiet", { busy: busy() }]}>
            {t("Change password")}
          </button>
        </form>
      </section>
    </>
  );
}
