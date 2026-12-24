import { t } from "../lib/i18n";
import { session } from "../state/session";

export function About() {
  return (
    <section class="prose">
      <p>
        <strong>matinee {session().version}</strong>
      </p>
      <p>{t("Data and images: TMDB. Streaming: JustWatch.")}</p>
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
