"use client";

import Image from "next/image";

import { cn } from "@/lib/utils";

const PALETTE = [
  "#0f766e",
  "#b45309",
  "#7c3aed",
  "#be123c",
  "#1d4ed8",
  "#4d7c0f",
  "#a21caf",
  "#0e7490",
];

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function colorFor(name: string): string {
  let hash = 0;
  for (const character of name) hash = (hash * 31 + character.charCodeAt(0)) % 1000;
  return PALETTE[hash % PALETTE.length] ?? PALETTE[0]!;
}

export function UserAvatar({
  name,
  image,
  online = false,
  size = 40,
  className,
}: {
  name: string;
  image?: string;
  online?: boolean;
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={cn("relative inline-flex shrink-0", className)}
      style={{ width: size, height: size }}
    >
      {image ? (
        <Image
          src={image}
          alt={name}
          width={size}
          height={size}
          className="size-full rounded-full object-cover"
        />
      ) : (
        <span
          aria-hidden
          className="grid size-full place-items-center rounded-full text-xs font-semibold text-white"
          style={{ backgroundColor: colorFor(name) }}
        >
          {initials(name) || "?"}
        </span>
      )}

      {online ? (
        <span
          aria-hidden
          className="border-background absolute right-0 bottom-0 size-2.5 rounded-full border-2 bg-emerald-500"
        />
      ) : null}
      <span className="sr-only">{name}</span>
    </span>
  );
}
