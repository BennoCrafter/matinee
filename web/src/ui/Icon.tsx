import type { JSX } from "@solidjs/web";

// Functions, because a JSX element is one DOM node and can only sit in one place.
const PATHS = {
  check: () => <path d="M5 12.5l4.5 4.5L19 7.5" />,
  save: () => <path d="M7 4h10v16l-5-4-5 4z" />,
  list: () => <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />,
  search: () => <><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></>,
  home: () => <path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" />,
  book: () => <path d="M6 4h12v16H6zM10 4v16" />,
  back: () => <path d="M15 5l-7 7 7 7" />,
  next: () => <path d="M9 5l7 7-7 7" />,
  up: () => <path d="M5 15l7-7 7 7" />,
  down: () => <path d="M5 9l7 7 7-7" />,
  close: () => <path d="M6 6l12 12M18 6L6 18" />,
  edit: () => <path d="M4 20l1-4.5L16.5 4 20 7.5 8.5 19zM14 6.5l3.5 3.5" />,
  plus: () => <path d="M12 5v14M5 12h14" />,
  people: () => <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-4 2.9-6 6.5-6s6.5 2 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.5c2.2.8 3.5 2.7 3.5 5.5" /></>,
  chat: () => <path d="M4 5h16v11.5h-9L6.5 20v-3.5H4z" />,
  send: () => <path d="M12 19V5M5.5 11.5L12 5l6.5 6.5" />,
  stop: () => <path d="M7 7h10v10H7z" fill="currentColor" />,
  play: () => <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />,
  refresh: () => <path d="M19.5 12a7.5 7.5 0 1 1-2.4-5.5L19.5 9M19.5 4v5h-5" />,
  minus: () => <path d="M6 12h12" />,
  open: () => <path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" />,
  gear: () => <><circle cx="12" cy="12" r="3.2" /><path d="M12 2.8v2.7M12 18.5v2.7M2.8 12h2.7M18.5 12h2.7M5.5 5.5l1.9 1.9M16.6 16.6l1.9 1.9M18.5 5.5l-1.9 1.9M7.4 16.6l-1.9 1.9" /><circle cx="12" cy="12" r="6.8" /></>,
  share: () => <path d="M12 15V4M7.5 8L12 3.5 16.5 8M5 12.5V20h14v-7.5" />,
  sound: () => <path d="M4 9.5v5h3.5L12 19V5L7.5 9.5zM15.5 9a4.5 4.5 0 0 1 0 6M18 6a8.5 8.5 0 0 1 0 12" />,
  muted: () => <path d="M4 9.5v5h3.5L12 19V5L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5" />,
} satisfies Record<string, () => JSX.Element>;

export type IconName = keyof typeof PATHS;

export function Icon(props: { name: IconName }) {
  return (
    <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
      {PATHS[props.name]()}
    </svg>
  );
}
