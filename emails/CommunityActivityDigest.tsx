import * as React from "react";
import { Body, Button, Container, Head, Heading, Hr, Html, Link, Preview, Section, Text } from "@react-email/components";

/** Un aviso ya resumido para el correo (sin datos de terceros más allá del nombre). */
export interface DigestItem {
  type: string;
  actorName: string;
  body: string;
  url: string;
}

export interface CommunityActivityDigestProps {
  recipientName?: string;
  total?: number;
  items?: DigestItem[];
  preferencesUrl?: string;
  baseUrl?: string;
}

const SERIF = "Georgia, 'Playfair Display', 'Times New Roman', serif";
const SANS = "'Helvetica Neue', Arial, Helvetica, sans-serif";

const LABELS: Record<string, string> = {
  COMMENT: "respondió a tu publicación",
  REACTION: "reaccionó a tu publicación",
  GROUP_JOIN: "se unió a tu grupo",
  MODERATION: "revisó tu contenido",
};

/**
 * Resumen diario de actividad de la comunidad (Apéndice §4).
 *
 * Un solo correo por persona y pasada del cron: nada de un aviso por cada interacción.
 * Solo se envía si `MemberProfile.emailActivityOptIn` está encendido, y el
 * enlace de preferencias permite apagarlo sin entrar a la base.
 */
export function CommunityActivityDigest({
  recipientName = "",
  total = 0,
  items = [],
  preferencesUrl = "https://dharmakadabra.mx/mi-cuenta/perfil",
}: CommunityActivityDigestProps) {
  const greeting = recipientName ? `Hola, ${recipientName}.` : "Hola.";
  return (
    <Html lang="es">
      <Head />
      <Preview>{`${total} novedad${total === 1 ? "" : "es"} en tu comunidad`}</Preview>
      <Body style={styles.body}>
        <Container style={styles.card}>
          <Section style={styles.goldTopBar} />
          <Section style={styles.header}>
            <Text style={styles.eyebrow}>DHARMA KADABRA · COMUNIDAD</Text>
            <Heading style={styles.title}>Lo que pasó mientras estabas fuera</Heading>
            <Text style={styles.paragraph}>{greeting}</Text>
            <Text style={styles.paragraph}>
              {total === 1
                ? "Hay una novedad en tu comunidad."
                : `Hay ${total} novedades en tu comunidad.`}{" "}
              Las reunimos en un solo correo para no llenar tu bandeja.
            </Text>
          </Section>

          <Hr style={styles.hr} />

          <Section>
            {items.map((item, index) => (
              <Section key={`${item.url}-${index}`} style={styles.item}>
                <Text style={styles.itemTitle}>
                  {item.actorName ? `${item.actorName} ` : ""}
                  {LABELS[item.type] ?? "dejó una novedad"}
                </Text>
                {item.body ? <Text style={styles.itemBody}>{item.body}</Text> : null}
                <Link href={item.url} style={styles.itemLink}>
                  Ver en la comunidad →
                </Link>
              </Section>
            ))}
          </Section>

          <Button href={items[0]?.url ?? "https://dharmakadabra.mx/mi-cuenta/comunidad"} style={styles.button}>
            Abrir la comunidad
          </Button>

          <Hr style={styles.hr} />
          <Text style={styles.footer}>
            Recibes este resumen porque activaste los avisos de actividad.{" "}
            <Link href={preferencesUrl} style={styles.footerLink}>
              Puedes apagarlos aquí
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
  title: { color: "#2c2a26", fontFamily: SERIF, fontSize: 24, fontWeight: 400, margin: "0 0 16px" },
  paragraph: { color: "#4a4640", fontSize: 15, lineHeight: "24px", margin: "0 0 12px" },
  hr: { borderColor: "#ece4d6", margin: "20px 32px" },
  item: { padding: "0 32px 12px" },
  itemTitle: { color: "#2c2a26", fontSize: 15, fontWeight: 600, margin: "0 0 4px" },
  itemBody: { color: "#6b655c", fontSize: 14, lineHeight: "22px", margin: "0 0 4px" },
  itemLink: { color: "#9a7b3f", fontSize: 14, textDecoration: "underline" },
  button: {
    backgroundColor: "#2c2a26",
    borderRadius: 999,
    color: "#ffffff",
    display: "inline-block",
    fontSize: 14,
    margin: "12px 32px 0",
    padding: "12px 26px",
    textDecoration: "none",
  },
  footer: { color: "#8a8479", fontSize: 12, lineHeight: "20px", padding: "0 32px" },
  footerLink: { color: "#9a7b3f" },
};
