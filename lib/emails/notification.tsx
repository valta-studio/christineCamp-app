/** @jsxRuntime automatic */
/** @jsxImportSource react */
// The root tsconfig sets `jsx: preserve` for Next. The worker runs this file
// through tsx (esbuild), which would otherwise emit classic `React.createElement`
// calls and crash with "React is not defined". These per-file annotations pin the
// automatic runtime so the template renders identically under tsx, Next and Vitest.
import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Link,
  Preview,
  render,
  Section,
  Text,
} from '@react-email/components';
import type { CSSProperties } from 'react';
import type { Locale } from '@/i18n/config';
import type { Mail } from '@/lib/mail';

/**
 * The one HTML email template (react.email). Every outbound mail — pre-arrival
 * links, team invites, deadline alerts — shares the same shape: brand header,
 * heading, body copy, an optional call-to-action button, sign-off footer.
 *
 * All human-readable copy is passed in already translated (next-intl, no
 * hardcoded strings here). The plaintext body authored in the messages file is
 * reused verbatim as the multipart text part; this component turns that same
 * copy into HTML and promotes the link line to a real button.
 */
const BRAND = 'CampReg';

export type NotificationEmailProps = {
  /** Inbox preheader; the subject line doubles as this. */
  previewText: string;
  /** Bold heading at the top of the card; the subject line doubles as this. */
  heading: string;
  /** The same plaintext body used for the text part (paragraphs split on blank lines). */
  body: string;
  /** Optional button; its `href` is stripped from the body so the URL is not shown twice. */
  cta?: { label: string; href: string };
  /** Drives the <html lang> attribute for screen readers. */
  locale?: Locale;
};

/** Split the plaintext body into paragraphs and peel off the trailing sign-off. */
function splitBody(body: string): { paragraphs: string[]; footer: string } {
  const parts = body
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  // Every body ends with an em-dash signature ("— CampReg …"); style it as a footer.
  const last = parts[parts.length - 1];
  if (parts.length > 1 && last?.startsWith('—')) {
    parts.pop();
    return { paragraphs: parts, footer: last };
  }
  return { paragraphs: parts, footer: '' };
}

/** Drop the bare URL line from a paragraph — the button carries it instead. */
function stripHref(paragraph: string, href?: string): string {
  if (!href) return paragraph;
  return paragraph
    .split('\n')
    .filter((line) => line.trim() !== href)
    .join('\n')
    .trim();
}

export function NotificationEmail({ previewText, heading, body, cta, locale }: NotificationEmailProps) {
  const { paragraphs, footer } = splitBody(body);
  const visibleParagraphs = paragraphs.map((p) => stripHref(p, cta?.href)).filter(Boolean);

  return (
    <Html lang={locale ?? 'en'}>
      <Head />
      <Preview>{previewText}</Preview>
      <Body style={main}>
        <Container style={card}>
          <Text style={brand}>{BRAND}</Text>
          <Hr style={rule} />
          <Heading style={h1}>{heading}</Heading>
          {visibleParagraphs.map((paragraph, i) => (
            <Text key={i} style={text}>
              {paragraph}
            </Text>
          ))}
          {cta && (
            <>
              <Section style={buttonWrap}>
                <Button href={cta.href} style={button}>
                  {cta.label}
                </Button>
              </Section>
              <Text style={fallback}>
                <Link href={cta.href} style={fallbackLink}>
                  {cta.href}
                </Link>
              </Text>
            </>
          )}
          {footer && (
            <>
              <Hr style={rule} />
              <Text style={footerText}>{footer}</Text>
            </>
          )}
        </Container>
      </Body>
    </Html>
  );
}

/** Render the shared template to an HTML string and assemble the multipart Mail. */
export async function notificationMail(args: {
  to: string[];
  subject: string;
  text: string;
  cta?: { label: string; href: string };
  locale?: Locale;
}): Promise<Mail> {
  const html = await render(
    <NotificationEmail
      previewText={args.subject}
      heading={args.subject}
      body={args.text}
      cta={args.cta}
      locale={args.locale}
    />,
  );
  return { to: args.to, subject: args.subject, text: args.text, html };
}

const main: CSSProperties = {
  backgroundColor: '#f4f4f5',
  fontFamily:
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  padding: '24px 0',
};

const card: CSSProperties = {
  backgroundColor: '#ffffff',
  border: '1px solid #e4e4e7',
  borderRadius: '8px',
  margin: '0 auto',
  maxWidth: '560px',
  padding: '32px',
};

const brand: CSSProperties = {
  color: '#15803d',
  fontSize: '18px',
  fontWeight: 700,
  letterSpacing: '-0.01em',
  margin: '0',
};

const rule: CSSProperties = {
  borderColor: '#e4e4e7',
  margin: '20px 0',
};

const h1: CSSProperties = {
  color: '#18181b',
  fontSize: '20px',
  fontWeight: 600,
  lineHeight: '28px',
  margin: '0 0 16px',
};

const text: CSSProperties = {
  color: '#3f3f46',
  fontSize: '15px',
  lineHeight: '24px',
  margin: '0 0 16px',
  whiteSpace: 'pre-line',
};

const buttonWrap: CSSProperties = {
  margin: '8px 0 20px',
};

const button: CSSProperties = {
  backgroundColor: '#15803d',
  borderRadius: '6px',
  color: '#ffffff',
  display: 'inline-block',
  fontSize: '15px',
  fontWeight: 600,
  padding: '12px 20px',
  textDecoration: 'none',
};

const fallback: CSSProperties = {
  fontSize: '12px',
  lineHeight: '18px',
  margin: '0 0 8px',
  wordBreak: 'break-all',
};

const fallbackLink: CSSProperties = {
  color: '#71717a',
  textDecoration: 'underline',
};

const footerText: CSSProperties = {
  color: '#71717a',
  fontSize: '13px',
  lineHeight: '20px',
  margin: '0',
};
