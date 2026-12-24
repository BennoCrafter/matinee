// A conversation with the household's language model. It lives as long as the page is open, the server keeps nothing.
import { createStore, flush, snapshot } from "solid-js";
import { api } from "../lib/api";
import type { ChatAnswer, ChatMessage, ChatStep } from "../lib/types";

export type Turn = { ask: string; steps: ChatStep[]; answer: ChatAnswer | null; error: string; stopped: boolean };

const fresh = (ask: string): Turn => ({ ask, steps: [], answer: null, error: "", stopped: false });

/** What the server needs to know; questions that never got an answer are left out. */
export function messagesOf(turns: Turn[]): ChatMessage[] {
  const last = turns.length - 1;
  return turns.flatMap((turn, i): ChatMessage[] => {
    if (i === last) return [{ role: "user", text: turn.ask }];
    if (!turn.answer) return [];
    const titles = turn.answer.titles.map((pick) => pick.title.id);
    return [
      { role: "user", text: turn.ask },
      { role: "assistant", text: turn.answer.text, titles },
    ];
  });
}

export function createChat() {
  const [state, setState] = createStore<{ turns: Turn[]; busy: boolean }>({ turns: [], busy: false });
  let request = new AbortController();

  async function run(prepare: (turns: Turn[]) => void) {
    request.abort();
    const { signal } = (request = new AbortController());
    setState((s) => {
      prepare(s.turns);
      s.busy = true;
    });
    flush();
    const change = (fn: (turn: Turn) => void) => {
      if (!signal.aborted) setState((s) => fn(s.turns[s.turns.length - 1]));
    };
    const onStep = (step: ChatStep) =>
      change(({ steps }) => {
        const known = steps.find((s) => s.id === step.id);
        if (known) Object.assign(known, step);
        else steps.push(step);
      });
    await api.chat(messagesOf(snapshot(state.turns)), signal, onStep).then(
      (answer) => change((turn) => void (turn.answer = answer)),
      (e: Error) => change((turn) => void (turn.error = e.message)),
    );
    if (!signal.aborted) setState((s) => void (s.busy = false));
  }

  return {
    get turns() {
      return state.turns;
    },
    get busy() {
      return state.busy;
    },
    send(text: string) {
      if (text.trim() && !state.busy) run((turns) => void turns.push(fresh(text.trim())));
    },
    /** Asks the last question again. */
    retry() {
      run((turns) => {
        const last = turns[turns.length - 1];
        Object.assign(last, fresh(last.ask));
      });
    },
    stop() {
      request.abort();
      setState((s) => {
        s.turns[s.turns.length - 1].stopped = true;
        s.busy = false;
      });
    },
    clear() {
      request.abort();
      setState((s) => {
        s.turns = [];
        s.busy = false;
      });
    },
  };
}

export type Chat = ReturnType<typeof createChat>;
