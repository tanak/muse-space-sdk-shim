// Local stand-in for "@hatch/space-sdk/icons".
// A glyph is the plain-data icon shape the widget kit detects with
// `"paths" in icon && "viewBox" in icon`; Icon paints those paths as an
// inline SVG in the current text color.
import type { ReactElement } from "react";

export interface IconGlyphPath {
  d: string;
  fillRule?: "nonzero" | "evenodd" | "inherit";
  clipRule?: "nonzero" | "evenodd" | "inherit";
  fill?: string;
  opacity?: number | string;
}

export interface IconGlyph {
  viewBox: string;
  paths: ReadonlyArray<IconGlyphPath>;
}

export function Icon({
  glyph,
  size = 20,
  decorative,
}: {
  glyph: IconGlyph;
  size?: number;
  decorative?: boolean;
}): ReactElement {
  return (
    <svg
      viewBox={glyph.viewBox}
      width={size}
      height={size}
      aria-hidden={decorative || undefined}
    >
      {glyph.paths.map((p, i) => (
        <path
          key={i}
          d={p.d}
          fillRule={p.fillRule}
          clipRule={p.clipRule}
          fill={p.fill}
          opacity={p.opacity}
        />
      ))}
    </svg>
  );
}
