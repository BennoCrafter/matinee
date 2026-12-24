export function Chip(props: { on: boolean; onTap: () => void; label: string }) {
  return (
    <button type="button" class="chip" aria-pressed={props.on ? "true" : "false"} onClick={() => props.onTap()}>
      {props.label}
    </button>
  );
}
