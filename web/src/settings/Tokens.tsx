// Access tokens for Claude. A new one is shown once, together with the command that adds matinee to Claude Code.
import { createSignal, For, Show } from "solid-js";
import { api } from "../lib/api";
import { longDate } from "../lib/format";
import { known, t } from "../lib/i18n";
import { createLoad, useLoad } from "../lib/load";
import type { Token } from "../lib/types";
import { ask } from "../ui/Ask";
import { createBusy } from "../ui/buttons";
import { notify } from "../ui/Capsule";
import { Loaded } from "../ui/Loaded";
import { Part } from "./Part";

export function Tokens() {
  const tokens = useLoad(createLoad(api.tokens));
  const [fresh, setFresh] = createSignal<{ token: string; url: string } | null>(null);
  const { busy, run } = createBusy();

  const create = (form: HTMLFormElement) =>
    run(async () => {
      try {
        setFresh(await api.addToken(String(new FormData(form).get("name")).trim()));
        form.reset();
        await tokens.reload();
      } catch (e) {
        notify((e as Error).message);
      }
    });

  const revoke = async (token: Token) => {
    const sure = await ask({
      title: t("Revoke “{name}”?", { name: token.name }),
      text: t("Claude can't use matinee with this token anymore."),
      actions: [{ label: t("Revoke"), value: "yes", danger: true }],
    });
    if (!sure) return;
    await api.deleteToken(token.id).catch((e: Error) => notify(e.message));
    await tokens.reload();
  };

  return (
    <Part id="claude">
      <h2>{t("Claude access")}</h2>
      <p class="prose muted">{t("With a token, Claude can read your diary, log and rate what you watched, and save titles for later. It can't delete anything.")}</p>
      <form
        class="inline-form"
        onSubmit={(e) => {
          e.preventDefault();
          create(e.currentTarget);
        }}
      >
        <label class="labelled">
          {t("Name of the token")}
          <input class="input" name="name" required maxlength="40" autocomplete="off" placeholder={t("For example: Claude on the laptop")} />
        </label>
        <button type="submit" class={["button", { busy: busy() }]}>
          {t("Create token")}
        </button>
      </form>
      <Show when={fresh()}>
        {(f) => (
          <div class="card fresh-token" role="status">
            <p>
              <strong>{t("Copy it now. You won't see it again.")}</strong>
            </p>
            <Copy label={t("Token")} text={f().token} />
            <Copy label={t("Command for Claude Code")} text={`claude mcp add --transport http matinee ${f().url} --header "Authorization: Bearer ${f().token}"`} />
          </div>
        )}
      </Show>
      <Loaded from={tokens}>
        {(list) => (
          <Show when={list().length} fallback={<p class="muted">{t("No tokens yet.")}</p>}>
            <ul class="card rows">
              <For each={list()}>
                {(token) => (
                  <li>
                    <span>
                      <strong>{token.name}</strong>
                      <small class="muted">{t("Created on {date}", { date: longDate(token.created.slice(0, 10)) })}</small>
                    </span>
                    <button type="button" class="button text danger" onClick={() => revoke(token)}>
                      {t("Revoke")}
                    </button>
                  </li>
                )}
              </For>
            </ul>
          </Show>
        )}
      </Loaded>
    </Part>
  );
}

function Copy(props: { label: string; text: string }) {
  let field!: HTMLInputElement;
  const [copied, setCopied] = createSignal(false);
  const copy = () => {
    // not navigator.clipboard: browsers only offer it over https, and matinee often runs without at home
    field.select();
    setCopied(document.execCommand("copy"));
  };
  return (
    <div class="copy">
      <label class="labelled">
        {known(props.label)}
        <input ref={field} class="input mono" readonly value={props.text} onFocus={(e) => e.currentTarget.select()} />
      </label>
      <button type="button" class="button quiet" onClick={copy}>
        {copied() ? t("Copied") : t("Copy")}
      </button>
    </div>
  );
}
