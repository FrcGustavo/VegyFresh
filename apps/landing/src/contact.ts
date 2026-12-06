export type Contact = { href: string | null; label: string };

export const facebookUrl = 'https://www.facebook.com/profile.php?id=61584337326260';

// Accept official links that keep the phone number out of the URL.
const whatsappContactUrl = /^https:\/\/wa\.me\/(?:message\/[A-Za-z0-9]+|(?=[A-Za-z0-9_.]*[A-Za-z])[A-Za-z0-9_.]+)$(?!\s)/;

export function resolveContact(whatsappUrl?: string): Contact {
  if (whatsappUrl && !whatsappContactUrl.test(whatsappUrl)) {
    throw new Error('WhatsApp contact URL must be a canonical HTTPS wa.me username or Business short link.');
  }

  return { href: whatsappUrl || null, label: 'Contáctanos aquí' };
}
