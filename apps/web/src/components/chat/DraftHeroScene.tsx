import windowScene from "./draft-hero-window.webp";

/** The moonlit window behind the start screen. Dark themes only: the picture fades to black. */
export function DraftHeroScene() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 @container-size hidden overflow-hidden dark:[@media(min-height:44rem)]:block"
    >
      {/* The window sill sits 47% down the picture; it lands just above the headline. */}
      <img
        src={windowScene}
        alt=""
        draggable={false}
        className="absolute top-[calc(62cqh-14rem)] left-1/2 h-[min(calc((62cqh-15.5rem)*2.43),68rem)] w-auto max-w-none -translate-x-1/2 -translate-y-[47%] mask-b-from-55% mix-blend-lighten select-none"
      />
    </div>
  );
}
