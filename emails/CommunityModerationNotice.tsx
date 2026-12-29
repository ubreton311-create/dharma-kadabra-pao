import * as React from "react";
import { Body, Button, Container, Head, Heading, Hr, Html, Link, Preview, Section, Text } from "@react-email/components";

export interface CommunityModerationNoticeProps {
  recipientName?: string;
  /** Decisión aplicada: revisión, oculta, restablecida o retirada. */
  decision?: "PENDING" | "HIDDEN" | "PUBLISHED" | "REMOVED";
  reason?: string;
  excerpt?: string;
  targetType?: "POST" | "COMMENT";
  url?: string;
  appealWindowDays?: number;
  baseUrl?: string;
}

const SERIF = "Georgia, 'Playfair Display', 'Times New Roman', serif";
const SANS = "'Helvetica Neue', Arial, Helvetica, sans-serif";

const TITLES: Record<string, string> = {
  PENDING: "Tu contenido quedó en revisión",
  HIDDEN: "Ocultamos tu contenido mientras lo revisamos",
  PUBLISHED: "Tu contenido volvió a estar visible",
  REMOVED: "Tu contenido fue retirado",
};

const EXPLANATIONS: Record<string, string> = {
  PENDING:
    "El filtro de la comunidad detectó algo que conviene revisar antes de publicarlo. Mientras tanto, solo tú puedes verlo: puedes editarlo o esperar la revisión.",
  HIDDEN:
    "Para cuidar a la comunidad, tu contenido quedó oculto hasta que una moderadora lo revise. No se borró: sigue guardado y puedes apelar.",
  PUBLISHED:
    "Después de revisarlo, tu contenido vuelve a estar visible para la comunidad. Gracias por tu paciencia.",
  REMOVED:
    "Tu contenido fue retirado de la comunidad. Si crees que fue un error, puedes apelar dentro del plazo indicado abajo.",
};

/**
 * Aviso de moderación (Apéndice §13).
 *
 * Es transaccional: se envía siempre, sin depender del opt-in de actividad, y
 * nunca incluye datos de quien reportó. Explica la decisión, el motivo, el
 * plazo de apelación y el enlace para hacerlo.
 */
export function CommunityModerationNotice({
  recipientName = "",
  decision = "PENDING",
  reason = "",
  excerpt = "",
  targetType = "POST",
  url = "https://dharmakadabra.mx/mi-cuenta/comunidad",
  appealWindowDays = 15,
}: CommunityModerationNoticeProps) {
  const noun = targetType === "COMMENT" ? "comentario" : "publicación";
  return (
    <Html lang="es">
      <Head />
      <Preview>{TITLES[decision] ?? "Aviso de moderación"}</Preview>
      <Body style={styles.body}>
        <Container style={styles.card}>
          <Section style={styles.goldTopBar} />
          <Section style={styles.header}>
            <Text style={styles.eyebrow}>DHARMA KADABRA · COMUNIDAD</Text>
            <Heading style={styles.title}>{TITLES[decision] ?? "Aviso de moderación"}</Heading>
            <Text style={styles.paragraph}>{recipientName ? `Hola, ${recipientName}.` : "Hola."}</Text>
            <Text style={styles.paragraph}>{EXPLANATIONS[decision]}</Text>
          </Section>

          <Hr style={styles.hr} />

          <Section style={styles.box}>
            <Text style={styles.label}>Tu {noun}</Text>
            {excerpt ? <Text style={styles.quote}>“{excerpt}”</Text> : null}
            {reason ? (
              <>
                <Text style={styles.label}>Motivo</Text>
                <Text style={styles.paragraph}>{reason}</Text>
              </>
            ) : null}
          </Section>

          {decision !== "PUBLISHED" ? (
            <>
              <Text style={styles.paragraph}>
                Si no estás de acuerdo, puedes apelar durante los próximos {appealWindowDays} días
                desde tu cuenta. Una persona revisará el caso.
              </Text>
              <Button href={url} style={styles.button}>
                Ver y apelar
              </Button>
            </>
          ) : (
            <Button href={url} style={styles.button}>
              Ver en la comunidad
            </Button>
          )}

          <Hr style={styles.hr} />
          <Text style={styles.footer}>
            Este aviso es parte del cuidado de la comunidad y no depende de tus preferencias de
            correo.{" "}
            <Link href="https://dharmakadabra.mx/mi-cuenta/comunidad" style={styles.footerLink}>
              Ir a la comunidad
            </Link>
            .
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

const styles = {
  body: { backgroundColor: "#f7f3ec", margin: 0, padding: "32px 0", fontFamily: SANS },
  card: { backgroundColor: "#ffffff", borderRadius: 18, maxWidth: 560, margin: "0 auto", padding: "0 0 28px" },
  goldTopBar: { backgroundColor: "#c8a35a", height: 6, borderTopLeftRadius: 18, borderTopRightRadius: 18 },
  header: { padding: "28px 32px 0" },
  eyebrow: { color: "#9a7b3f", fontSize: 11, letterSpacing: 2, margin: "0 0 8px", textTransform: "uppercase" as const },
  title: { color: "#2c2a26", fontFamily: SERIF, fontSize: 23, fontWeight: 400, margin: "0 0 16px" },
  paragraph: { color: "#4a4640", fontSize: 15, lineHeight: "24px", margin: "0 0 12px" },
  hr: { borderColor: "#ece4d6", margin: "20px 32px" },
  box: { backgroundColor: "#faf6ee", borderRadius: 12, margin: "0 32px", padding: "16px 20px" },
  label: { color: "#9a7b3f", fontSize: 11, letterSpacing: 1.5, margin: "0 0 4px", textTransform: "uppercase" as const },
  quote: { color: "#2c2a26", fontFamily: SERIF, fontSize: 16, fontStyle: "italic", lineHeight: "24px", margin: "0 0 12px" },
  button: {
    backgroundColor: "#2c2a26",
    borderRadius: 999,
    color: "#ffffff",
    display: "inline-block",
    fontSize: 14,
    margin: "8px 32px 0",
    padding: "12px 26px",
    textDecoration: "none",
  },
  footer: { color: "#8a8479", fontSize: 12, lineHeight: "20px", padding: "0 32px" },
  footerLink: { color: "#9a7b3f" },
};
