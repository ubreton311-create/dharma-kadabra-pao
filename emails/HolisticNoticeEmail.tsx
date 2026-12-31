import * as React from "react";
import { Body, Button, Container, Head, Heading, Html, Preview, Section, Text } from "@react-email/components";

export interface HolisticNoticeEmailProps {
  title?: string;
  body?: string;
  targetUrl?: string;
  ctaLabel?: string;
  baseUrl?: string;
}

const SERIF = "Georgia, 'Playfair Display', 'Times New Roman', serif";
const SANS = "'Helvetica Neue', Arial, Helvetica, sans-serif";

/** Aviso transaccional de la Red Holística (PR 4). Nunca incluye datos privados ajenos. */
export function HolisticNoticeEmail({
  title = "Novedad en tu Red Holística",
  body = "",
  targetUrl = "/mi-cuenta/notificaciones",
  ctaLabel = "Ver en mi cuenta",
  baseUrl = "https://dharmakadabra.mx",
}: HolisticNoticeEmailProps) {
  const absolute = targetUrl.startsWith("http") ? targetUrl : `${baseUrl.replace(/\/$/, "")}${targetUrl.startsWith("/") ? "" : "/"}${targetUrl}`;
  return (
    <Html lang="es">
      <Head />
      <Preview>{title}</Preview>
      <Body style={{ backgroundColor: "#f6f1e8", fontFamily: SANS, margin: 0, padding: "24px 0" }}>
        <Container style={{ backgroundColor: "#fffdf9", border: "1px solid #e5d7be", borderRadius: 20, maxWidth: 560, padding: "0 28px 28px" }}>
          <Section style={{ backgroundColor: "#c59b5f", height: 4, margin: "0 -28px 28px" }} />
          <Text style={{ color: "#8a6b3e", fontSize: 10, fontWeight: 700, letterSpacing: "0.24em", textTransform: "uppercase" }}>
            Dharma Kadabra · Red Holística
          </Text>
          <Heading as="h1" style={{ color: "#3f2e22", fontFamily: SERIF, fontSize: 26, fontWeight: 500, margin: "10px 0 14px" }}>
            {title}
          </Heading>
          {body ? <Text style={{ color: "#5d4b3c", fontSize: 14, lineHeight: "1.65", margin: 0 }}>{body}</Text> : null}
          <Section style={{ marginTop: 24 }}>
            <Button
              href={absolute}
              style={{ backgroundColor: "#c59b5f", borderRadius: 999, color: "#3f2e22", fontSize: 12, fontWeight: 700, padding: "12px 22px", textDecoration: "none" }}
            >
              {ctaLabel}
            </Button>
          </Section>
          <Text style={{ color: "#9a8978", fontSize: 11, marginTop: 28 }}>
            Recibes este aviso porque tienes actividad en la Red Holística. Puedes gestionar tus conversaciones y seguridad desde tu cuenta.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
