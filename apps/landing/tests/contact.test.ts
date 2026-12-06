import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveContact } from '../src/contact.ts';

test('keeps WhatsApp as the primary action while its destination is pending', () => {
  const expected = {
    href: null,
    label: 'Contáctanos aquí',
  };
  assert.deepEqual(resolveContact(), expected);
  assert.deepEqual(resolveContact(''), expected);
});

test('accepts a canonical WhatsApp username link', () => {
  assert.deepEqual(resolveContact('https://wa.me/vegyfresh_mx'), {
    href: 'https://wa.me/vegyfresh_mx',
    label: 'Contáctanos aquí',
  });
});

test('accepts an official WhatsApp Business short link', () => {
  const href = 'https://wa.me/message/ABC123';
  assert.deepEqual(resolveContact(href), { href, label: 'Contáctanos aquí' });
});

test('rejects unsupported links without exposing the value', () => {
  for (const value of [
    'https://wa.me/1234567890',
    'https://wa.me/vegyfresh_mx?text=hola',
    'https://wa.me/vegyfresh_mx#contacto',
    'https://wa.me/vegyfresh_mx/',
    'http://wa.me/vegyfresh_mx',
    'https://www.wa.me/vegyfresh_mx',
    'https://wa.link/abc123',
    ' https://wa.me/vegyfresh_mx ',
    'https://wa.me/message/',
    'https://wa.me/message/ABC123?text=hola',
    'https://wa.me/message/ABC123/otro',
    'https://wa.me/message/ABC123\n',
  ]) {
    assert.throws(() => resolveContact(value), (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.equal(error.message.includes(value), false);
      return true;
    });
  }
});
