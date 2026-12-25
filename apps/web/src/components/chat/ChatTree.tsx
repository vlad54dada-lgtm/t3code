import tree from "./chat-tree.avif";
import blurredTree from "./chat-tree-blurred.avif";

const TREE_CLASS_NAME =
  "absolute right-0 bottom-0 h-[min(100%,50rem)] w-auto max-w-none aspect-[13/17]";

const FIRST_LEAF_MS = 12_000;
const LEAF_GAP_MS = [45_000, 110_000] as const;
const LEAF_FALL_MS = [11_000, 16_000] as const;
const MIN_GUTTER_PX = 96;

const between = (min: number, max: number) => min + Math.random() * (max - min);

/** One swaying fall: transforms and opacity only, so the compositor runs it alone. */
function fall(leaf: SVGElement, gutter: HTMLElement) {
  const x = between(0.15, 0.85) * gutter.clientWidth;
  const top = between(0.25, 0.5) * gutter.clientHeight;
  const distance = gutter.clientHeight * 0.92 - top;
  const sway = between(14, 30) * (Math.random() < 0.5 ? -1 : 1);
  const turn = between(-60, 60);
  const swings = 6;
  const frames = Array.from({ length: swings + 1 }, (_, swing) => ({
    transform: `translate(${x + (swing % 2 === 0 ? -sway : sway)}px, ${top + (distance * swing) / swings}px) rotate(${turn + (swing % 2 === 0 ? 38 : -38)}deg) rotateY(${swing * 50}deg)`,
    opacity: swing === 0 || swing === swings ? 0 : 0.85,
    easing: "ease-in-out",
  }));
  return leaf.animate(frames, { duration: between(...LEAF_FALL_MS) });
}

/** Drops a leaf now and then. Between leaves nothing animates, so an idle chat stays idle. */
function dropLeaves(gutter: HTMLElement | null) {
  const leaf = gutter?.querySelector("svg");
  if (!gutter || !leaf) return;
  const view = gutter.ownerDocument.defaultView ?? window;
  const reducedMotion = view.matchMedia("(prefers-reduced-motion: reduce)");
  let animation: Animation | null = null;
  let timer = view.setTimeout(drop, FIRST_LEAF_MS);
  function drop() {
    timer = view.setTimeout(drop, between(...LEAF_GAP_MS));
    if (view.document.hidden || reducedMotion.matches) return;
    if (gutter!.clientWidth >= MIN_GUTTER_PX) animation = fall(leaf!, gutter!);
  }
  return () => {
    view.clearTimeout(timer);
    animation?.cancel();
  };
}

/**
 * A misty autumn tree in the free space right of the chat column. Dark themes only. Where the
 * column covers it a blurred copy takes over; the blur is in the picture, so scrolling costs none.
 */
export function ChatTree() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 @container hidden overflow-hidden select-none dark:block"
    >
      <div className="absolute inset-0 [--gutter:calc(var(--chat-lane-inset-end,0px)+max(0px,(100cqw-var(--chat-lane-inset-start,0px)-var(--chat-lane-inset-end,0px)-var(--chat-content-max-width))/2))] [--sharp-until:calc(var(--gutter)-4rem)] [--blurred-from:calc(var(--gutter)+1rem)] [--clear-until:calc(100%-var(--blurred-from))] [--solid-from:calc(100%-var(--sharp-until))] @max-3xl:hidden">
        <div className="absolute inset-0 opacity-60 mask-r-from-(--clear-until) mask-r-to-(--solid-from)">
          <img src={blurredTree} alt="" draggable={false} className={TREE_CLASS_NAME} />
        </div>
        <div className="absolute inset-0 mask-l-from-(--sharp-until) mask-l-to-(--blurred-from)">
          <img src={tree} alt="" draggable={false} className={TREE_CLASS_NAME} />
        </div>
        <div ref={dropLeaves} className="absolute inset-y-0 right-0 w-(--gutter)">
          <svg viewBox="0 0 16 10" className="absolute top-0 left-0 h-2 w-3.25 opacity-0">
            <path d="M0 5C4 .2 10.500 .6 16 5 10.500 9.400 4 9.800 0 5z" className="fill-warning" />
            <path d="M0 5h14" className="stroke-black/50" strokeWidth=".8" />
          </svg>
        </div>
      </div>
    </div>
  );
}
