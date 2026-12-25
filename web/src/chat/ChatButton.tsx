// The round button in the corner and the panel it opens: beside the page on a wide screen, over it on a phone.
import { createEffect, createSignal, flush, For, Match, onSettled, Show, Switch } from "solid-js";
import { known, t } from "../lib/i18n";
import { useLoad } from "../lib/load";
import { path } from "../lib/router";
import type { Card, ChatAnswer, ChatStep } from "../lib/types";
import { keys } from "../search/SearchField";
import { meta, settings } from "../state/session";
import { CardActions } from "../ui/CardActions";
import { closeOnEscape } from "../ui/escape";
import { Failed } from "../ui/Failed";
import { Icon } from "../ui/Icon";
import { OfferBadge } from "../ui/OfferBadge";
import { SavedBadge } from "../ui/SavedBadge";
import { Poster, TitleLink } from "../ui/Poster";
import { type Chat, createChat, type Turn } from "./chat";

const wide = () => matchMedia("(min-width: 860px)").matches;

export function ChatButton() {
  useLoad(meta);
  return (
    <Show when={meta.data?.llm && settings().chat}>
      <Corner />
    </Show>
  );
}

function Corner() {
  const chat = createChat();
  const [open, setOpen] = createSignal(false);
  let button!: HTMLButtonElement;
  let dialog!: HTMLDialogElement;
  let field!: HTMLTextAreaElement;
  let heading!: HTMLHeadingElement;

  onSettled(() => chat.clear); // signed out or switched off
  onSettled(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "j" || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return;
      e.preventDefault(); // Chrome shows downloads, Safari jumps to the selection
      if (document.querySelector("dialog:modal:not(.chat)")) return; // something lies on top
      if (dialog.open) close();
      else show(true);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  const show = (typing = wide()) => {
    setOpen(true);
    flush();
    if (wide()) dialog.show();
    else dialog.showModal();
    // on a phone the keyboard would hide the examples
    if (typing) field.focus();
    else heading.focus();
  };
  const hide = () => {
    dialog.close();
    setOpen(false);
  };
  const close = () => {
    hide();
    flush();
    button.focus({ preventScroll: true });
  };
  closeOnEscape(open, close);
  const leave = () => {
    if (dialog.open && !wide()) hide();
  };
  createEffect(path, leave); // a title opened from in here, or from an entry that lies on top

  return (
    <>
      <button ref={button} type="button" class={["chat-button", { away: open() }]} aria-label={t("Ask matinee")} title={`${t("Ask matinee")} (${keys("J")})`} aria-keyshortcuts="Meta+J Control+J" aria-expanded={open() ? "true" : "false"} onClick={() => show()}>
        <Icon name="chat" />
      </button>
      <dialog
        ref={dialog}
        class="dialog chat"
        aria-label={t("Ask matinee")}
        onClose={() => open() && close()}
      >
        <header>
          <h2 ref={heading} tabindex={-1}>
            {t("Ask matinee")}
          </h2>
          <Show when={chat.turns.length}>
            <button
              type="button"
              class="button text"
              onClick={() => {
                chat.clear();
                field.focus();
              }}
            >
              {t("New chat")}
            </button>
          </Show>
          <a class="round" href="/settings/ai/chat" aria-label={t("Chat settings")} onClick={leave}>
            <Icon name="gear" />
          </a>
          <button type="button" class="round" aria-label={t("Close")} onClick={close}>
            <Icon name="close" />
          </button>
        </header>
        <Talk chat={chat} onLeave={leave} />
        <Composer chat={chat} field={(el) => (field = el)} />
      </dialog>
    </>
  );
}

function seasonal() {
  const month = new Date().getMonth();
  if (month === 11) return t("A cosy Christmas film");
  if (month === 9) return t("Something spooky, but not too scary");
  if (month > 4 && month < 8) return t("A film for a warm summer evening");
  return t("Something cosy for a rainy evening");
}

function Talk(props: { chat: Chat; onLeave: () => void }) {
  let box!: HTMLDivElement;
  // a new question or answer starts at the top, so a long answer is read from its beginning
  createEffect(
    () => [props.chat.turns.length, props.chat.busy],
    () => {
      const last = box.querySelector<HTMLElement>(".turn:last-of-type");
      if (last) box.scrollTop = last.offsetTop - 12;
    },
  );
  // while it works the newest step stays in sight
  createEffect(
    () => ({ busy: props.chat.busy, steps: props.chat.turns.at(-1)?.steps.map((s) => s.titles.length).join() }),
    ({ busy }) => {
      if (busy) box.scrollTop = box.scrollHeight;
    },
  );
  return (
    <div ref={box} class="talk" role="log" aria-label={t("Conversation")} tabindex={0}>
      <Show
        when={props.chat.turns.length}
        fallback={
          <div class="examples">
            <p class="muted">{t("It searches films and shows for you and knows your diary.")}</p>
            <For each={[seasonal, () => t("Something funny under 100 minutes"), () => t("What did I like best this year?")]}>
              {(example) => (
                <button type="button" class="button quiet" onClick={() => props.chat.send(example())}>
                  {example()}
                </button>
              )}
            </For>
          </div>
        }
      >
        <For each={props.chat.turns} keyed={false}>
          {(turn) => <TurnView turn={turn()} chat={props.chat} onLeave={props.onLeave} />}
        </For>
      </Show>
    </div>
  );
}

function TurnView(props: { turn: Turn; chat: Chat; onLeave: () => void }) {
  return (
    <div class="turn">
      <p class="asked">{props.turn.ask}</p>
      <Switch>
        <Match when={props.turn.answer}>{(answer) => <Answer answer={answer()} onLeave={props.onLeave} />}</Match>
        <Match when={props.turn.error}>{(error) => <Failed error={error()} retry={props.chat.retry} />}</Match>
        <Match when={props.turn.stopped}>
          <p class="muted">{t("Stopped.")}</p>
        </Match>
        <Match when={true}>
          <Show when={props.turn.steps.length} fallback={<p class="working">{t("Thinking")}</p>}>
            <Steps steps={props.turn.steps} live />
          </Show>
        </Match>
      </Switch>
      <Show when={(props.turn.answer || props.turn.error || props.turn.stopped) && props.turn.steps.length}>
        <details class="how">
          <summary class="muted small">
            <span>{[t("How I searched"), props.turn.answer?.model, props.turn.answer && seconds(props.turn.answer.seconds)].filter(Boolean).join(" · ")}</span>
            <Icon name="down" />
          </summary>
          <Steps steps={props.turn.steps} />
        </details>
      </Show>
    </div>
  );
}

const seconds = (n: number) => `${Math.max(1, Math.round(n))} s`;

/** live: the answer is still on its way */
function Steps(props: { steps: ChatStep[]; live?: boolean }) {
  return (
    <ol class="steps">
      <For each={props.steps} keyed={(step) => step.id}>
        {(step) => (
          <li class={{ bad: step().state === "failed" }}>
            <Show when={step().state !== "running" || !props.live} fallback={<i class="spinner" />}>
              <Icon name={step().state === "done" ? "check" : step().state === "failed" ? "close" : "minus"} />
            </Show>
            <span class="step-text" title={step().text}>
              {step().text}
              <Show when={step().state === "failed"}>
                <small class="error"> {t("Didn't work")}</small>
              </Show>
            </span>
            <small class="muted">
              {[step().found !== null && t("{n} found", { n: step().found ?? 0 }), step().state !== "running" && step().seconds >= 1 && seconds(step().seconds)].filter(Boolean).join(" · ")}
            </small>
            <Show when={step().detail}>{(detail) => <small class="muted step-more">{detail()}</small>}</Show>
            <Show when={step().titles.length}>
              <ul class="step-more">
                <For each={step().titles} keyed={(title) => title.id}>
                  {(title) => (
                    <li>
                      <a href={`/title/${title().id}`} aria-label={t("Open {title}", { title: title().title })} title={title().title}>
                        <Poster card={title()} size="w185" />
                      </a>
                    </li>
                  )}
                </For>
              </ul>
            </Show>
          </li>
        )}
      </For>
    </ol>
  );
}

function Answer(props: { answer: ChatAnswer; onLeave: () => void }) {
  return (
    <>
      <p class="answer">{props.answer.text}</p>
      <ul>
        <For each={props.answer.titles}>{(pick) => <Pick card={pick.title} reason={pick.reason} onLeave={props.onLeave} />}</For>
      </ul>
    </>
  );
}

function Pick(props: { card: Card; reason: string; onLeave: () => void }) {
  const watch = () => (/^https?:/.test(props.card.watch?.url ?? "") ? props.card.watch : null);
  return (
    <li class="pick">
      <TitleLink card={props.card} onOpen={props.onLeave}>
        <Poster card={props.card} size="w185">
          <OfferBadge card={props.card} />
          <SavedBadge card={props.card} />
        </Poster>
        <span>
          <strong>{props.card.title}</strong> <small class="muted">{props.card.year}</small>
          <small>{props.reason}</small>
        </span>
      </TitleLink>
      <div class="pick-actions">
        <Show when={watch()} fallback={<span class="muted small">{props.card.watch && known(props.card.watch.label)}</span>}>
          {(offer) => (
            <a class="button text" href={offer().url ?? ""} target="_blank" rel="noreferrer">
              {offer().type === "search" ? known(offer().label) : t("Watch on {name}", { name: known(offer().label) })}
              <Icon name="open" />
            </a>
          )}
        </Show>
        <CardActions card={props.card} />
      </div>
    </li>
  );
}

function Composer(props: { chat: Chat; field: (el: HTMLTextAreaElement) => void }) {
  let field!: HTMLTextAreaElement;
  const send = () => {
    if (props.chat.busy) return;
    props.chat.send(field.value);
    field.value = "";
  };
  return (
    <form
      class="composer"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <textarea
        ref={(el) => {
          field = el;
          props.field(el);
        }}
        class="input"
        rows={1}
        maxlength={1000}
        enterkeyhint="send"
        aria-label={t("Your question")}
        placeholder={t("What do you feel like?")}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
          e.preventDefault();
          send();
        }}
      />
      <Show
        when={props.chat.busy}
        fallback={
          <button type="submit" class="send" aria-label={t("Send")}>
            <Icon name="send" />
          </button>
        }
      >
        <button
          type="button"
          class="send"
          aria-label={t("Stop")}
          onClick={() => {
            props.chat.stop();
            field.focus();
          }}
        >
          <Icon name="stop" />
        </button>
      </Show>
    </form>
  );
}
