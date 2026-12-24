// Login, and the first account on a new server.
import { createSignal, Show } from "solid-js";
import { api } from "../lib/api";
import { known, t } from "../lib/i18n";

export function SignIn(props: { setup: boolean }) {
  const [error, setError] = createSignal("");
  const [busy, setBusy] = createSignal(false);

  const submit = async (e: SubmitEvent & { currentTarget: HTMLFormElement }) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const name = String(form.get("name")).trim();
    const password = String(form.get("password"));
    setBusy(true);
    setError("");
    try {
      await (props.setup ? api.setup(name, password) : api.login(name, password));
      location.reload(); // starts clean, with the cookie
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <main class="sign-in">
      <form onSubmit={submit}>
        <img src="/icon.svg" alt="" />
        <h1>{props.setup ? t("Welcome to matinee") : "matinee"}</h1>
        <Show when={props.setup}>
          <p class="muted">{t("Create the first account. You can add more people in the settings.")}</p>
        </Show>
        <label class="labelled">
          {t("Name")}
          <input class="input" name="name" required maxlength="40" autocomplete="username" autocapitalize="none" autofocus />
        </label>
        <label class="labelled">
          {t("Password")}
          <input
            class="input"
            name="password"
            type="password"
            required
            minlength={props.setup ? 8 : undefined}
            autocomplete={props.setup ? "new-password" : "current-password"}
          />
          <Show when={props.setup}>
            <small>{t("At least 8 characters")}</small>
          </Show>
        </label>
        <Show when={error()}>
          <p class="error" role="alert">
            {known(error())}
          </p>
        </Show>
        <button type="submit" class={["button", { busy: busy() }]} disabled={busy()}>
          {props.setup ? t("Create account") : t("Sign in")}
        </button>
      </form>
    </main>
  );
}
