/* eslint-disable @next/next/no-img-element */

/** The PH monogram. Plain <img> so it renders identically at any size. */
export function Logo({ size = 32, src, alt = "Pro Helper" }: { size?: number; src?: string; alt?: string }) {
  return (
    <img
      src={src || "/logo.png"}
      alt={alt}
      width={size}
      height={size}
      style={{ width: size, height: size, borderRadius: size * 0.22 }}
    />
  );
}
