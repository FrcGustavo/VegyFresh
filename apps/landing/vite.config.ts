import tailwindcss from '@tailwindcss/vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import react from '@vitejs/plugin-react';
import { nitro } from 'nitro/vite';
import { defineConfig, loadEnv } from 'vite';

import { resolveContact } from './src/contact.ts';

export default defineConfig(({ mode }) => {
  const { VEGYFRESH_WHATSAPP_URL } = loadEnv(mode, process.cwd(), 'VEGYFRESH_WHATSAPP_URL');
  const contact = resolveContact(VEGYFRESH_WHATSAPP_URL);

  return {
    define: { __VEGYFRESH_CONTACT__: JSON.stringify(contact) },
    plugins: [
      tailwindcss(),
      tanstackStart(),
      react(),
      nitro({
        renderer: false,
        preset: 'netlify-static',
        output: { publicDir: './dist' },
        prerender: { routes: ['/'], failOnError: true },
      }),
    ],
  };
});
