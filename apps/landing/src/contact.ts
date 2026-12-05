export type Contact = { href: string | null; label: string };

export const facebookUrl = 'https://www.facebook.com/profile.php?id=61584337326260';

// Require the canonical username path; phone numbers and redirect links must stay private.
const whatsappUsernameUrl = /^https:\/\/wa\.me\/(?=[A-Za-z0-9_.]*[A-Za-z])[A-Za-z0-9_.]+$(?!\s)/;

export function resolveContact(whatsappUrl?: string): Contact {
  if (whatsappUrl && !whatsappUsernameUrl.test(whatsappUrl)) {
    throw new Error('WhatsApp contact URL must be a canonical HTTPS wa.me username link.');
  }

  return { href: whatsappUrl || null, label: 'Contáctanos aquí' };
}
