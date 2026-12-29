/**
 * Avatar de la comunidad · Fase 2 Comunidad 2027.
 *
 * Si hay imagen se pinta con `next/image`; si no, iniciales sobre el dorado de
 * la marca. Es un componente tonto (sin `"use client"`) para poder usarlo
 * tanto en el servidor como dentro de los componentes interactivos.
 */
import Image from "next/image";
import type { CommunityAuthorDto } from "@/lib/community/types";

export function CommunityAvatar({
  author,
  size = 40,
}: {
  author: Pick<CommunityAuthorDto, "displayName" | "avatarUrl" | "initials">;
  size?: number;
}) {
  const dimension = `${size}px`;

  if (author.avatarUrl) {
    return (
      <Image
        src={author.avatarUrl}
        alt={author.displayName}
        width={size}
        height={size}
        className="rounded-full border border-dk-linea object-cover"
        style={{ width: dimension, height: dimension }}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-full border border-dk-linea bg-dk-oro/18 font-serif text-dk-oro-tinta"
      style={{ width: dimension, height: dimension, fontSize: Math.max(11, size * 0.34) }}
    >
      {author.initials || "✦"}
    </span>
  );
}
