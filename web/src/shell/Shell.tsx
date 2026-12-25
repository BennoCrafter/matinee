// Navigation around the pages: a sidebar on wide screens, floating tabs on a phone.
import type { JSX } from "@solidjs/web";
import { For, onSettled } from "solid-js";
import { ChatButton } from "../chat/ChatButton";
import { EntrySheet } from "../entry/EntrySheet";
import { t } from "../lib/i18n";
import { path } from "../lib/router";
import { openOverlay, startSearch } from "../search/search";
import { keys } from "../search/SearchField";
import { SearchOverlay } from "../search/SearchOverlay";
import { me } from "../state/session";
import { AskHost } from "../ui/Ask";
import { Avatar } from "../ui/Avatar";
import { Icon, type IconName } from "../ui/Icon";
import { Safe } from "../ui/Safe";

const PAGES: { href: string; icon: IconName; label: () => string }[] = [
  { href: "/", icon: "home", label: () => t("Start") },
  { href: "/lists", icon: "save", label: () => t("Lists") },
  { href: "/diary", icon: "book", label: () => t("Diary") },
];

const isCurrent = (href: string) => (href === "/" ? path() === "/" : path().startsWith(href));

function PageLink(props: { href: string; icon: IconName; label: string }) {
  return (
    <a href={props.href} aria-current={isCurrent(props.href) ? "page" : undefined}>
      <Icon name={props.icon} />
      <span>{props.label}</span>
    </a>
  );
}

export function Shell(props: { children: JSX.Element }) {
  onSettled(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return;
      e.preventDefault();
      if (!document.querySelector("dialog:modal")) startSearch();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  return (
    <>
      <div class="shell">
        <nav class="sidebar" aria-label={t("Pages")}>
          <a class="brand" href="/">
            <img src="/icon.svg" alt="" />
            matinee
          </a>
          <button type="button" onClick={startSearch}>
            <Icon name="search" />
            <span>{t("Search")}</span>
            <kbd>{keys("K")}</kbd>
          </button>
          <For each={PAGES}>{(page) => <PageLink href={page.href} icon={page.icon} label={page.label()} />}</For>
          <span class="spring" />
          <PageLink href="/settings" icon="gear" label={t("Settings")} />
          <a href="/settings/account">
            <Avatar person={me()} />
            <span>{me().name}</span>
          </a>
        </nav>
        <main tabindex={-1}>
          {props.children}
          <footer class="credit">{t("Data and images: TMDB. Streaming: JustWatch.")}</footer>
        </main>
        <div class="dock">
          <nav aria-label={t("Pages")}>
            <For each={PAGES}>{(page) => <PageLink href={page.href} icon={page.icon} label={page.label()} />}</For>
          </nav>
          <button type="button" class="dock-search" aria-label={t("Search")} onClick={openOverlay}>
            <Icon name="search" />
          </button>
        </div>
      </div>
      <Safe>
        <ChatButton />
      </Safe>
      <Safe>
        <SearchOverlay />
      </Safe>
      <Safe>
        <EntrySheet />
      </Safe>
      <AskHost />
    </>
  );
}
