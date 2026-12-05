import { createFileRoute } from '@tanstack/react-router';
import { LandingPage } from '../LandingPage';
import type { Contact } from '../contact';

declare const __VEGYFRESH_CONTACT__: Contact;

export const Route = createFileRoute('/')({
  component: Home,
});

function Home() {
  return <LandingPage contact={__VEGYFRESH_CONTACT__} />;
}
