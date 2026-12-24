// Paints a screen of the recap. What is on screen and what gets shared is the same picture.
import type { Block, Color, Picture, Slide } from "./slides";

export const WIDTH = 1080;
export const HEIGHT = 1920;
const PAD = 90;
const [TOP, BOTTOM] = [210, 1750]; // above are the buttons, below is the name
const INK = "#2b1a10";
const CREAM = "#fffaea";

/** Background and text; every pair has a contrast of at least 5.5. */
export const COLORS: Record<Color, [string, string]> = { mustard: ["#eab02f", INK], petrol: ["#1f5a6e", CREAM], red: ["#9f293a", CREAM], coral: ["#f2705a", INK], cream: [CREAM, INK] };

export type Images = Map<string, HTMLImageElement>;
type Painter = { height: number; paint: (y: number, progress: number) => void };
type Ctx = CanvasRenderingContext2D;

const font = (size: number, weight = 800) => `${weight} ${size}px "Nunito Variable", system-ui, sans-serif`;
const ease = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;

export function wrap(text: string, width: number, measure: (text: string) => number) {
  const lines: string[] = [];
  for (const word of text.split(/[ \n]+/)) {
    const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && measure(longer) <= width) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

function shorten(ctx: Ctx, text: string, width: number) {
  if (ctx.measureText(text).width <= width) return text;
  let cut = text;
  while (cut && ctx.measureText(`${cut}…`).width > width) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

/** The biggest size at which the text fits on so many lines. */
function writing(ctx: Ctx, text: string, max: number, min: number, most: number, weight = 800): Painter & { lines: string[] } {
  const width = WIDTH - 2 * PAD;
  const measure = (s: string) => ctx.measureText(s).width;
  let size = max;
  let lines: string[] = [];
  for (; ; size -= 4) {
    ctx.font = font(size, weight);
    lines = wrap(text, width, measure);
    if (size <= min || (lines.length <= most && lines.every((l) => measure(l) <= width))) break;
  }
  const step = size * (size > 100 ? 1.02 : 1.25);
  return {
    lines,
    height: lines.length * step,
    paint(y) {
      ctx.font = font(size, weight);
      this.lines.forEach((line, i) => ctx.fillText(line, PAD, y + size * 0.85 + i * step, width));
    },
  } as Painter & { lines: string[] };
}

function picture(ctx: Ctx, image: HTMLImageElement | undefined, item: Picture, x: number, y: number, w: number, h: number, radius: number) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.clip();
  if (image) {
    const zoom = Math.max(w / image.naturalWidth, h / image.naturalHeight);
    const [iw, ih] = [w / zoom, h / zoom];
    ctx.drawImage(image, (image.naturalWidth - iw) / 2, 0, iw, ih, x, y, w, h);
  } else {
    const alpha = ctx.globalAlpha;
    ctx.globalAlpha = alpha * 0.2;
    ctx.fillRect(x, y, w, h);
    ctx.globalAlpha = alpha;
    const name = item.title.split(" ").map((word) => word[0]).slice(0, 2).join(""); // the title itself stands below
    ctx.font = font(w * 0.3);
    ctx.fillText(name, x + (w - ctx.measureText(name).width) / 2, y + h / 2 + w * 0.1);
  }
  ctx.restore();
}

function pictures(ctx: Ctx, items: Picture[], images: Images, round: boolean): Painter {
  const gap = 36;
  const columns = Math.min(3, items.length);
  const width = Math.min((WIDTH - 2 * PAD - gap * (columns - 1)) / columns, 470);
  const height = round ? width : width * 1.5;
  const words = (items.some((i) => i.title && items.length > 1) ? 46 : 0) + (items.some((i) => i.caption) ? 44 : 0);
  const step = height + (words && words + 14) + gap;
  return {
    height: Math.ceil(items.length / columns) * step - gap,
    paint(y, progress) {
      items.forEach((item, i) => {
        const [x, top] = [PAD + (i % columns) * (width + gap), y + Math.floor(i / columns) * step];
        const shown = ease(progress * (1 + items.length * 0.2) - i * 0.2);
        ctx.save();
        ctx.globalAlpha *= shown;
        ctx.translate(0, (1 - shown) * 60);
        picture(ctx, images.get(item.path ?? ""), item, x, top, width, height, round ? width / 2 : 22);
        let line = top + height + 48;
        if (item.title && items.length > 1) {
          ctx.font = font(34);
          ctx.fillText(shorten(ctx, item.title, width), x, line);
          line += 44;
        }
        if (item.caption) {
          ctx.font = font(34, 600);
          ctx.fillText(shorten(ctx, item.caption, width), x, line);
        }
        ctx.restore();
      });
    },
  };
}

function painter(ctx: Ctx, block: Block, images: Images): Painter {
  const width = WIDTH - 2 * PAD;
  switch (block.type) {
    case "kicker":
      return writing(ctx, block.text, 50, 40, 2);
    case "big": {
      const text = writing(ctx, block.text, 230, 80, 2);
      const { lines } = text;
      return {
        height: text.height,
        paint(y, progress) {
          if (block.count !== undefined) text.lines = lines.map((l) => l.replace(String(block.count), String(Math.round((block.count as number) * progress))));
          text.paint(y, progress);
        },
      };
    }
    case "text":
      return writing(ctx, block.text, 76, 52, 6);
    case "small":
      return writing(ctx, block.text, 48, 40, 4, 600);
    case "posters":
      return pictures(ctx, block.items, images, false);
    case "faces":
      return pictures(ctx, block.items, images, true);
    case "rows":
      return {
        height: block.items.length * 110,
        paint(y, progress) {
          ctx.font = font(46);
          block.items.forEach((row, i) => {
            const top = y + i * 110;
            const number = ctx.measureText(row.value).width;
            ctx.fillText(shorten(ctx, row.label, width - number - 40), PAD, top + 42);
            ctx.fillText(row.value, PAD + width - number, top + 42);
            ctx.beginPath();
            ctx.roundRect(PAD, top + 60, Math.max(18, width * row.share * progress), 18, 9);
            ctx.fill();
          });
        },
      };
    case "months": {
      const step = width / 12;
      const most = Math.max(...block.values);
      return {
        height: 480,
        paint(y, progress) {
          ctx.font = font(36);
          block.values.forEach((n, i) => {
            const tall = Math.max(10, (n / most) * 400 * progress);
            ctx.save();
            if (n < most) ctx.globalAlpha *= 0.45;
            ctx.beginPath();
            ctx.roundRect(PAD + i * step + 6, y + 400 - tall, step - 12, tall, 10);
            ctx.fill();
            ctx.restore();
            const letter = block.names[i][0];
            ctx.fillText(letter, PAD + i * step + (step - ctx.measureText(letter).width) / 2, y + 456);
          });
        },
      };
    }
    case "stats":
      return {
        height: Math.ceil(block.items.length / 2) * 190,
        paint(y) {
          block.items.forEach((item, i) => {
            const [x, top] = [PAD + (i % 2) * (width / 2), y + Math.floor(i / 2) * 190];
            ctx.font = font(120);
            ctx.fillText(item.value, x, top + 105);
            ctx.font = font(42, 600);
            ctx.fillText(shorten(ctx, item.label, width / 2 - 20), x, top + 160);
          });
        },
      };
  }
}

/** time: 0 is empty, 1 is finished; the blocks come in one after the other */
export function draw(canvas: HTMLCanvasElement, slide: Slide, images: Images, time = 1) {
  const ctx = canvas.getContext("2d") as Ctx;
  const [ground, text] = COLORS[slide.color];
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = text;
  ctx.font = font(40);
  const name = `matinee`;
  if (slide.blocks.every((b) => b.type !== "kicker" || b.text !== name)) ctx.fillText(name, PAD, HEIGHT - 80);

  const gap = 44;
  const painters = slide.blocks.map((b) => painter(ctx, b, images));
  const height = painters.reduce((sum, p) => sum + p.height + gap, -gap);
  const zoom = Math.min(1, (BOTTOM - TOP) / height); // a long note or five posters with long names still fit
  ctx.translate(PAD * (1 - zoom), TOP + (BOTTOM - TOP - height * zoom) / 2);
  ctx.scale(zoom, zoom);
  let y = 0;
  painters.forEach((p, i) => {
    const progress = ease(time * (1 + painters.length * 0.25) - i * 0.25);
    ctx.save();
    ctx.globalAlpha = progress;
    ctx.translate(0, (1 - progress) * 50);
    p.paint(y, progress);
    ctx.restore();
    y += p.height + gap;
  });
}
