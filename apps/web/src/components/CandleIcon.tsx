import type { SVGProps } from "react";

/** A lit candle: an agent is working. The flame keeps its own color. */
export function CandleIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 14 18" fill="none" {...props}>
      <path
        d="M4.5 9.5h5v7h-5zM3 16.5h8M7 9.5V8"
        strokeWidth="1.3"
        className="stroke-muted-foreground"
      />
      <path
        d="M7 .8c1.7 2.2 2.3 3.5 2.3 4.7a2.3 2.3 0 0 1-4.6 0C4.700 4.300 5.300 3 7 .8z"
        className="fill-warning"
      />
    </svg>
  );
}
