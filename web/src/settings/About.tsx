import { t } from "../lib/i18n";
import { session } from "../state/session";

export function About() {
  return (
    <section class="prose">
      <p>
        <strong>matinee {session().version}</strong>
      </p>
      <p>
        <a href="https://matinee.bennowo.de" target="_blank" rel="noreferrer">
          matinee.bennowo.de
        </a>
        {" · "}
        {t("Made by")}{" "}
        <a href="https://github.com/BennoCrafter" target="_blank" rel="noreferrer">
          BennoCrafter
        </a>
      </p>
      <p>{t("Data and images: TMDB. Streaming: JustWatch.")}</p>
      <p>{t("Trailers come from YouTube and load only when you play them.")}</p>
      <p>{t("This product uses the TMDB API but is not endorsed or certified by TMDB.")}</p>
      <p>
        <a href="https://www.themoviedb.org" target="_blank" rel="noreferrer">
          themoviedb.org
        </a>
        {" · "}
        <a href="https://www.justwatch.com" target="_blank" rel="noreferrer">
          justwatch.com
        </a>
      </p>
    </section>
  );
}
