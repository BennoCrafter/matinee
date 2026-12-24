import { known, t } from "../lib/i18n";

export function Failed(props: { error: string; retry: () => void }) {
  return (
    <div class="failed" role="alert">
      <p>{known(props.error)}</p>
      <button type="button" class="button quiet" onClick={() => props.retry()}>
        {t("Try again")}
      </button>
    </div>
  );
}
