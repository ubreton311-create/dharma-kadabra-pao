/**
 * Perfil extendido · Fase 1 Comunidad 2027.
 *
 * Formulario de `/mi-cuenta/perfil`: valida con el mismo esquema zod que la
 * API (`lib/member-profile`) y guarda con `PUT /api/mi-cuenta/perfil`. La
 * foto viaja aparte a `/api/mi-cuenta/perfil/avatar` (Blob si está
 * configurado); sin almacenamiento, la UI conserva el avatar de iniciales.
 */

"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { memberProfileApi } from "@/lib/api-client";
import {
  PROFILE_INTEREST_OPTIONS,
  memberProfileSchema,
  type MemberProfileDto,
  type MemberProfileInput,
  type MemberProfileValues,
} from "@/lib/member-profile";
import { DkButton, cx } from "@/components/dk/ui";

const FIELD =
  "w-full rounded-lg border border-dk-linea bg-white/90 px-3 py-2 text-sm text-dk-cafe focus:border-dk-oro focus:outline-none";

const VISIBILITY_OPTIONS = [
  {
    value: "PUBLIC",
    label: "Público",
    hint: "Tu perfil puede verse fuera de la comunidad.",
  },
  {
    value: "MEMBERS",
    label: "Solo la comunidad",
    hint: "Visible para las demás clientas con acceso.",
  },
  {
    value: "PRIVATE",
    label: "Privado",
    hint: "Solo tú puedes ver este perfil.",
  },
] as const;

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function MemberProfileForm({
  initialProfile,
  customerName,
}: {
  initialProfile: MemberProfileDto | null;
  customerName: string;
}) {
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialProfile?.avatarUrl ?? null);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [feedbackIsError, setFeedbackIsError] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<MemberProfileInput, unknown, MemberProfileValues>({
    resolver: zodResolver(memberProfileSchema),
    defaultValues: {
      displayName: initialProfile?.displayName || customerName,
      bio: initialProfile?.bio ?? "",
      interests: initialProfile?.interests ?? [],
      visibility: initialProfile?.visibility ?? "MEMBERS",
      emailActivityOptIn: initialProfile?.emailActivityOptIn ?? false,
    },
  });

  const selectedInterests = watch("interests") ?? [];
  const displayName = watch("displayName") || customerName;

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function onSubmit(values: MemberProfileValues) {
    setBusy(true);
    setFeedback(null);

    const saved = await memberProfileApi.update(values);
    if (!saved.ok) {
      setBusy(false);
      setFeedbackIsError(true);
      setFeedback(saved.error.error);
      return;
    }

    if (file) {
      const uploaded = await memberProfileApi.uploadAvatar(file);
      setBusy(false);
      if (uploaded.ok) {
        setAvatarUrl(uploaded.data.avatarUrl);
        setFile(null);
        setFeedbackIsError(false);
        setFeedback("Tu perfil y tu foto quedaron guardados.");
      } else {
        setFeedbackIsError(true);
        setFeedback(
          uploaded.error.code === "AVATAR_UNAVAILABLE"
            ? "Tu perfil se guardó, pero la subida de fotos aún no está activada."
            : `Tu perfil se guardó, pero no pudimos subir tu foto: ${uploaded.error.error}`,
        );
      }
      return;
    }

    setBusy(false);
    setAvatarUrl(saved.data.profile.avatarUrl);
    setFeedbackIsError(false);
    setFeedback("Tu perfil quedó guardado.");
  }

  const shownAvatar = previewUrl ?? avatarUrl;

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="mx-auto w-full max-w-[640px]">
      {/* Avatar: foto guardada, vista previa o iniciales como placeholder. */}
      <div className="mb-8 flex flex-wrap items-center gap-4">
        <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-full border border-dk-linea bg-dk-arena">
          {shownAvatar ? (
            <Image src={shownAvatar} alt="" width={96} height={96} className="h-full w-full object-cover" />
          ) : (
            <span
              aria-hidden="true"
              className="flex h-full w-full items-center justify-center font-serif text-3xl text-dk-oro-tinta"
            >
              {initials(displayName) || "D"}
            </span>
          )}
        </div>
        <div className="min-w-[220px] flex-1">
          <label htmlFor="dk-profile-avatar" className="mb-1 block text-[10px] uppercase tracking-[.18em] text-dk-humo">
            Foto de perfil
          </label>
          <input
            id="dk-profile-avatar"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            className="block w-full text-[13px] text-dk-cafe file:mr-3 file:cursor-pointer file:rounded-full file:border file:border-dk-linea file:bg-white/80 file:px-4 file:py-2 file:text-[11px] file:font-semibold file:text-dk-oro-tinta"
          />
          <p className="mt-1 text-[12px] leading-relaxed text-dk-humo">
            JPG, PNG o WebP · hasta 2 MB. Si la subida no está activada, tu perfil se guarda igual con tus iniciales.
          </p>
        </div>
      </div>

      <div className="space-y-5">
        <div>
          <label htmlFor="dk-profile-name" className="mb-1 block text-[10px] uppercase tracking-[.18em] text-dk-humo">
            Nombre visible
          </label>
          <input
            id="dk-profile-name"
            type="text"
            autoComplete="name"
            maxLength={80}
            placeholder="Como quieres aparecer en la comunidad"
            className={FIELD}
            {...register("displayName")}
          />
          {errors.displayName ? (
            <p role="alert" className="mt-1 text-[13px] font-medium text-[#7A1F1F]">
              {errors.displayName.message}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="dk-profile-bio" className="mb-1 block text-[10px] uppercase tracking-[.18em] text-dk-humo">
            Bio
          </label>
          <textarea
            id="dk-profile-bio"
            rows={4}
            maxLength={500}
            placeholder="Cuéntanos un poco de tu camino…"
            className={FIELD}
            {...register("bio")}
          />
          {errors.bio ? (
            <p role="alert" className="mt-1 text-[13px] font-medium text-[#7A1F1F]">
              {errors.bio.message}
            </p>
          ) : null}
        </div>

        <fieldset>
          <legend className="mb-2 text-[10px] uppercase tracking-[.18em] text-dk-humo">Intereses</legend>
          <div className="flex flex-wrap gap-2">
            {PROFILE_INTEREST_OPTIONS.map((option) => {
              const checked = selectedInterests.includes(option);
              return (
                <label
                  key={option}
                  className={cx(
                    "cursor-pointer rounded-full border px-3.5 py-2 text-[12px] font-medium transition focus-within:ring-2 focus-within:ring-dk-oro",
                    checked
                      ? "border-dk-oro bg-dk-oro text-dk-cafe"
                      : "border-dk-linea bg-white/70 text-dk-cafe hover:border-dk-oro",
                  )}
                >
                  <input type="checkbox" value={option} className="sr-only" {...register("interests")} />
                  {option}
                </label>
              );
            })}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-[10px] uppercase tracking-[.18em] text-dk-humo">Visibilidad</legend>
          <div className="space-y-2">
            {VISIBILITY_OPTIONS.map((option) => (
              <label
                key={option.value}
                className="flex cursor-pointer items-start gap-3 rounded-xl border border-dk-linea bg-white/60 px-4 py-3 transition focus-within:ring-2 focus-within:ring-dk-oro hover:border-dk-oro"
              >
                <input type="radio" value={option.value} className="mt-0.5 accent-[#765421]" {...register("visibility")} />
                <span>
                  <span className="block text-[13px] font-semibold text-dk-cafe">{option.label}</span>
                  <span className="block text-[12px] leading-relaxed text-dk-humo">{option.hint}</span>
                </span>
              </label>
            ))}
          </div>
          {errors.visibility ? (
            <p role="alert" className="mt-1 text-[13px] font-medium text-[#7A1F1F]">
              {errors.visibility.message}
            </p>
          ) : null}
        </fieldset>

        <fieldset className="sm:col-span-2">
          <legend className="mb-2 text-[10px] uppercase tracking-[.18em] text-dk-humo">Correos</legend>
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-dk-linea bg-white/60 px-4 py-3 transition hover:border-dk-oro">
            <input type="checkbox" className="mt-0.5 accent-[#765421]" {...register("emailActivityOptIn")} />
            <span>
              <span className="block text-[13px] font-semibold text-dk-cafe">
                Un resumen al día de la actividad de la comunidad
              </span>
              <span className="block text-[12px] leading-relaxed text-dk-humo">
                Agrupamos las respuestas y reacciones en un solo correo por hora. Si lo dejas
                apagado, igual te avisaremos si moderamos algo tuyo.
              </span>
            </span>
          </label>
        </fieldset>
      </div>

      {feedback ? (
        <p
          role="status"
          className={cx(
            "mt-6 rounded-xl border px-4 py-3 text-[12px] leading-relaxed",
            feedbackIsError
              ? "border-[#7A1F1F]/40 bg-white/70 text-[#7A1F1F]"
              : "border-dk-oro bg-dk-oro/12 text-dk-oro-tinta",
          )}
        >
          {feedback}
        </p>
      ) : null}

      <div className="mt-8">
        <DkButton type="submit" variant="gold" disabled={busy} className="min-h-[44px] px-8 text-[11px]">
          {busy ? "Guardando…" : "Guardar perfil"}
        </DkButton>
      </div>
    </form>
  );
}
