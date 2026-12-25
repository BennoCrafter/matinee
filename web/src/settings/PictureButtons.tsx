import { Show } from "solid-js";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import type { Me } from "../lib/types";
import { me, takeMe } from "../state/session";
import { createBusy } from "../ui/buttons";
import { notify } from "../ui/Capsule";

const SIZE = 512;

/** The middle of the picture as a small square. Drawing it again also drops where it was taken. */
async function square(file: File) {
  const picture = await createImageBitmap(file).catch(() => {
    throw new Error(t("This picture can't be opened"));
  });
  const side = Math.min(picture.width, picture.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const paper = canvas.getContext("2d") as CanvasRenderingContext2D;
  paper.fillStyle = "#fff"; // JPEG has no transparency
  paper.fillRect(0, 0, SIZE, SIZE);
  paper.drawImage(picture, (picture.width - side) / 2, (picture.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  return new Promise<Blob>((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error(t("This picture can't be opened")))), "image/jpeg", 0.88));
}

export function PictureButtons() {
  let input!: HTMLInputElement;
  const { busy, run } = createBusy();
  const save = (action: () => Promise<Me>) =>
    run(async () => {
      try {
        takeMe(await action());
      } catch (e) {
        notify((e as Error).message);
      }
    });
  return (
    <div class="actions">
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const [file] = e.currentTarget.files ?? [];
          e.currentTarget.value = ""; // the same file can be chosen again
          if (file) save(async () => api.savePicture(await square(file)));
        }}
      />
      <button type="button" class={["button", "quiet", { busy: busy() }]} onClick={() => input.click()}>
        {me().picture ? t("Change picture") : t("Add a picture")}
      </button>
      <Show when={me().picture}>
        <button type="button" class="button text" onClick={() => save(api.deletePicture)}>
          {t("Remove picture")}
        </button>
      </Show>
    </div>
  );
}
