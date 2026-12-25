import { For, onSettled, Show } from "solid-js";
import { api } from "../lib/api";
import { known, t } from "../lib/i18n";
import { createLoad, useLoad } from "../lib/load";
import type { Import } from "../lib/types";
import { notify } from "../ui/Capsule";
import { createBusy } from "../ui/buttons";
import { Part } from "./Part";

const LIMIT = 20 * 1024 * 1024;

export function LetterboxdImport() {
  const state = useLoad(createLoad(async () => ({ job: await api.import() })));
  const { busy, run } = createBusy();
  const job = () => state.data?.job;

  onSettled(() => {
    const timer = setInterval(() => job()?.running && state.reload(), 1000);
    return () => clearInterval(timer);
  });

  const start = (file: File) =>
    run(async () => {
      if (file.size > LIMIT) return notify(t("This file is too big, the limit is 20 MB"));
      try {
        await api.startImport(file);
      } catch (e) {
        notify((e as Error).message);
      }
      await state.reload();
    });

  return (
    <Part id="import">
      <h2>{t("Letterboxd import")}</h2>
      <p class="prose muted">{t("On letterboxd.com, open Settings, Data and choose “Export your data”. Then pick the zip file here. You can import again later without getting anything twice.")}</p>
      <label class={["button", "quiet", "file", { busy: busy() || !!job()?.running }]}>
        {t("Choose the zip file")}
        <input
          type="file"
          accept=".zip,application/zip"
          disabled={busy() || job()?.running}
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = ""; // the same file can be picked again
            if (file) start(file);
          }}
        />
      </label>
      <Show when={job()}>{(j) => <Progress job={j()} />}</Show>
    </Part>
  );
}

function Progress(props: { job: Import }) {
  return (
    <div class="card import">
      <Show
        when={props.job.running}
        fallback={
          <p role="status">
            <Show
              when={props.job.error}
              fallback={t("Done: {added} entries added, {listed} titles on the watchlist, {skipped} already there.", { added: props.job.added, listed: props.job.listed, skipped: props.job.skipped })}
            >
              {(error) => <span class="error">{known(error())}</span>}
            </Show>
          </p>
        }
      >
        <label class="labelled">
          {t("{done} of {total} films", { done: props.job.done, total: props.job.total })}
          <progress max={props.job.total || 1} value={props.job.done} />
        </label>
      </Show>
      <Show when={props.job.missing.length}>
        <details class="more" open={props.job.missing.length < 10}>
          <summary>{t("Not found: {n}", { n: props.job.missing.length })}</summary>
          <ul>
            <For each={props.job.missing}>{(name) => <li>{name}</li>}</For>
          </ul>
        </details>
      </Show>
    </div>
  );
}
