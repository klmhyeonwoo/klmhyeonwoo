"use client";

import Link, { type LinkProps } from "next/link";
import { useRouter } from "next/navigation";
import { type ComponentProps, useCallback, useRef } from "react";

type PrefetchLinkProps = LinkProps & Omit<ComponentProps<typeof Link>, keyof LinkProps>;

// Fetch an article on intent, never the entire visible list.
export function PrefetchLink({ href, onFocus, onMouseEnter, onTouchStart, ...props }: PrefetchLinkProps) {
  const router = useRouter();
  const hasPrefetched = useRef(false);
  const prefetch = useCallback(() => {
    if (hasPrefetched.current || typeof href !== "string") return;
    hasPrefetched.current = true;
    router.prefetch(href);
  }, [href, router]);

  return (
    <Link
      {...props}
      href={href}
      prefetch={false}
      onMouseEnter={(event) => {
        prefetch();
        onMouseEnter?.(event);
      }}
      onFocus={(event) => {
        prefetch();
        onFocus?.(event);
      }}
      onTouchStart={(event) => {
        prefetch();
        onTouchStart?.(event);
      }}
    />
  );
}
