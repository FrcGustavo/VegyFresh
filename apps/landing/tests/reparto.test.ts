import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const script = readFileSync(new URL('../public/reparto.js', import.meta.url), 'utf8');

function loadAnimation(reducedMotion = false) {
  const signs = new Set<string>();
  const translations: number[] = [];
  const drawing = {
    fillText: (text: string) => signs.add(text),
    setTransform: () => {
      signs.clear();
      translations.length = 0;
    },
    translate: (x: number) => translations.push(x),
  };
  const ctx = new Proxy(drawing, {
    get: (target, key) => Reflect.get(target, key) ?? (() => undefined),
  });
  const toggleListeners = new Map<string, () => void>();
  const canvas = { hidden: true, width: 1440, height: 540, clientWidth: 1440, clientHeight: 540, getContext: () => ctx };
  const poster = { hidden: false };
  const toggleAttributes = new Map<string, string>();
  const toggle = {
    hidden: true,
    setAttribute: (name: string, value: string) => toggleAttributes.set(name, value),
    toggleAttribute: (name: string, enabled: boolean) => {
      if (enabled) toggleAttributes.set(name, '');
      else toggleAttributes.delete(name);
    },
    addEventListener: (event: string, listener: () => void) => toggleListeners.set(event, listener),
  };
  const elements = new Map<string, unknown>([
    ['[data-reparto-canvas]', canvas],
    ['[data-reparto-poster]', poster],
    ['[data-reparto-toggle]', toggle],
  ]);
  const frames = new Map<number, (time: number) => void>();
  let frameId = 0;
  let setVisibility: (visible: boolean) => void = () => assert.fail('Observer was not initialized');
  let resize: () => void = () => assert.fail('Resize observer was not initialized');

  runInNewContext(script, {
    document: {
      hidden: false,
      querySelectorAll: () => [{ querySelector: (selector: string) => elements.get(selector) }],
      addEventListener: () => undefined,
    },
    window: {
      IntersectionObserver: true,
      ResizeObserver: class {
        constructor(callback: () => void) {
          resize = callback;
        }
        observe() {}
      },
      devicePixelRatio: 2,
      matchMedia: () => ({ matches: reducedMotion, addEventListener: () => undefined }),
      requestAnimationFrame: (callback: (time: number) => void) => {
        frames.set(++frameId, callback);
        return frameId;
      },
      cancelAnimationFrame: (id: number) => frames.delete(id),
    },
    IntersectionObserver: class {
      constructor(enter: (entries: { isIntersecting: boolean }[]) => void) {
        setVisibility = (isIntersecting) => enter([{ isIntersecting }]);
      }
      observe() {}
    },
  });

  return {
    canvas, poster, toggle, toggleAttributes, frames, signs,
    setVisibility,
    resize,
    cameraX: () => -translations[0],
    sees: (x: number) => {
      const left = -translations[0];
      return x >= left && x <= left + canvas.width / canvas.height * 540;
    },
    click: () => toggleListeners.get('click')?.(),
    tick: (time: number) => {
      const frame = frames.entries().next().value;
      assert.ok(frame);
      frames.delete(frame[0]);
      frame[1](time);
    },
  };
}

test('visits both landmarks, reaches the restaurant, then supports replay', () => {
  const app = loadAnimation();
  assert.equal(app.canvas.hidden, false);
  assert.equal(app.toggle.hidden, false);
  assert.equal(app.poster.hidden, true);
  assert.equal(app.frames.size, 0);
  app.setVisibility(true);
  app.tick(0);
  assert.ok(app.signs.has('VegyFresh'));
  app.tick(8000);
  assert.ok(app.sees(1370), 'Bellas Artes is in the frame');
  app.tick(12000);
  assert.ok(app.sees(2510), 'El Ángel is in the frame');
  app.tick(17700);
  assert.ok(app.signs.has('Tu restaurante'));
  app.tick(23000);
  assert.equal(app.toggleAttributes.get('aria-label'), 'Repetir animación');
  assert.equal(app.toggleAttributes.has('data-playing'), false);
  assert.equal(app.frames.size, 0);
  app.click();
  app.tick(23100);
  assert.ok(app.signs.has('VegyFresh'));
});

test('pans forward with no camera jumps from the store to the restaurant', () => {
  const app = loadAnimation();
  app.setVisibility(true);
  app.tick(0);
  const start = app.cameraX();
  let previous = start;
  for (let time = 100; time <= 22200; time += 100) {
    app.tick(time);
    const current = app.cameraX();
    assert.ok(current >= previous && current - previous < 35, `Camera jumped at ${time} ms`);
    previous = current;
  }
  assert.ok(previous - start > 3000);
});

test('resizes the canvas to fit the viewport without restarting the route', () => {
  const app = loadAnimation();
  app.setVisibility(true);
  app.tick(0);
  app.tick(12000);
  app.canvas.clientWidth = 390;
  app.canvas.clientHeight = 304;
  app.resize();
  assert.equal(app.canvas.width, 780);
  assert.equal(app.canvas.height, 608);
  assert.ok(app.sees(2510), 'El Ángel stays in the frame');
  assert.equal(app.toggleAttributes.get('aria-label'), 'Pausar animación');
});

test('starts still with reduced motion and cancels frames when paused or off screen', () => {
  const app = loadAnimation(true);
  app.setVisibility(true);
  assert.equal(app.toggleAttributes.get('aria-label'), 'Reproducir animación');
  assert.equal(app.toggleAttributes.has('data-playing'), false);
  assert.equal(app.frames.size, 0);
  app.click();
  assert.equal(app.toggleAttributes.has('data-playing'), true);
  app.tick(0);
  app.tick(1200);
  const pausedCamera = app.cameraX();
  app.click();
  assert.equal(app.toggleAttributes.get('aria-label'), 'Continuar animación');
  assert.equal(app.toggleAttributes.has('data-playing'), false);
  assert.equal(app.frames.size, 0);
  app.click();
  assert.equal(app.frames.size, 1);
  app.setVisibility(false);
  assert.equal(app.frames.size, 0);
  app.setVisibility(true);
  app.tick(15000);
  assert.equal(app.cameraX(), pausedCamera);
});
