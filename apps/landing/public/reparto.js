const sceneHeight = 540;
const departureTime = 2820;
const arrivalTime = 17600;
const pickupTime = 18100;
const walkTime = 18750;
const handoffTime = 21500;
const deliveredTime = 22200;
const duration = 22800;
const shopTruckX = 232;
const restaurantTruckX = 3370;
const palaceX = 1370;
const monumentX = 2510;
const restaurantX = 3240;
const truckY = 466;

function progress(time, start, end) {
  return Math.max(0, Math.min(1, (time - start) / (end - start)));
}

function glide(time, start, end, from, to) {
  const t = progress(time, start, end);
  return from + (to - from) * t * t * (3 - 2 * t);
}

function box(ctx, x, y, w, h, color, radius = 0) {
  ctx.fillStyle = color;
  if (!radius || !ctx.roundRect) {
    ctx.fillRect(x, y, w, h);
    return;
  }
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
}

function shape(ctx, color, points) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.closePath();
  ctx.fill();
}

function oval(ctx, x, y, rx, ry, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function title(ctx, text, x, y, size, color = '#183b35') {
  ctx.fillStyle = color;
  ctx.font = `800 ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

const skyline = [
  [0, 220, 98], [106, 178, 116], [232, 216, 79], [320, 197, 119],
  [450, 237, 100], [560, 152, 109], [682, 206, 97], [785, 187, 94],
];

function sky(ctx, width, cameraX) {
  box(ctx, 0, 0, width, sceneHeight, '#dcebe1');
  oval(ctx, width * 0.82 - cameraX * 0.025, 111, 58, 58, '#f7dda3');

  // The skyline moves more slowly than the storefronts to preserve depth during the pan.
  const skylineX = cameraX * 0.35;
  const firstTile = Math.floor(skylineX / 900) * 900;
  for (let tile = firstTile; tile < skylineX + width; tile += 900) {
    for (const [x, top, w] of skyline) {
      box(ctx, tile + x - skylineX, top, w, 438 - top, '#b5cec1', 3);
    }
  }
}

const buildings = [
  [-410, 180, 230, '#a8bcb0'], [-180, 225, 262, '#d9b89c'],
  [576, 200, 181, '#d9bd98'], [757, 154, 174, '#8fab9c'], [931, 215, 124, '#c5aa96'],
  [1720, 192, 172, '#d1b792'], [1892, 147, 149, '#99afa2'], [2041, 208, 169, '#c1b09e'],
  [2210, 168, 126, '#8fa99e'], [2671, 158, 151, '#a1b5a8'],
  [2822, 195, 147, '#d3bc9c'], [2969, 159, 167, '#92aa9f'],
  [3136, 207, 107, '#c4a999'], [3243, 240, 215, '#b8b7a0'],
  [3917, 172, 181, '#8ea99b'], [4098, 216, 230, '#d3b696'], [4328, 191, 250, '#a7b9a8'],
];

function building(ctx, x, y, w, color) {
  box(ctx, x, y, w, 438 - y, color);
  box(ctx, x, y, w, 8, '#4c6d6255');
  box(ctx, x, 377, w, 61, '#586f6224');
  for (let column = x + 16; column + 20 < x + w - 8; column += 39) {
    for (let row = y + 23; row <= 350; row += 38) {
      box(ctx, column, row, 18, 24, '#315c5860', 3);
      box(ctx, column - 2, row + 23, 22, 3, '#f0e3cc90', 1);
    }
  }
}

function tower(ctx, x, top, w) {
  box(ctx, x, top, w, 438 - top, '#86a8a0', 4);
  box(ctx, x + w * 0.38, top - 22, w * 0.24, 24, '#86a8a0', 2);
  box(ctx, x + w * 0.49, top - 39, 3, 20, '#779990');
  for (let y = top + 14; y < 390; y += 13) {
    box(ctx, x + 7, y, w - 14, 3, '#d2e3d96b');
  }
}

function street(ctx, left, right) {
  const width = right - left;
  box(ctx, left, 418, width, 36, '#d2dccd');
  box(ctx, left, 449, width, 6, '#e6e5cb');
  box(ctx, left, 455, width, sceneHeight - 455, '#a3b6ad');
  box(ctx, left, 455, width, 6, '#879f94');

  for (let x = Math.floor(left / 144) * 144; x < right; x += 144) {
    box(ctx, x, 513, 77, 4, '#e8ebd8', 2);
  }
}

function streetlamp(ctx, x) {
  box(ctx, x - 3, 339, 6, 106, '#617e73', 2);
  box(ctx, x - 11, 437, 22, 8, '#617e73', 2);
  box(ctx, x, 336, 24, 5, '#617e73', 2);
  box(ctx, x + 18, 338, 13, 6, '#faf0c4', 2);
}

function crate(ctx, x, y) {
  oval(ctx, x + 9, y, 7, 8, '#f6bc56');
  oval(ctx, x + 22, y - 3, 8, 9, '#e58259');
  oval(ctx, x + 35, y + 1, 7, 8, '#90ae65');
  box(ctx, x, y + 1, 43, 21, '#c58e55', 3);
  box(ctx, x, y + 4, 43, 4, '#eab980', 2);
  box(ctx, x, y + 14, 43, 4, '#a66d48', 2);
}

function shop(ctx) {
  box(ctx, 82, 183, 494, 260, '#e8d7ab', 6);
  box(ctx, 72, 180, 513, 15, '#3b7064', 5);
  box(ctx, 129, 207, 405, 61, '#205e51', 5);
  title(ctx, 'VegyFresh', 331, 238, 37, '#fff2ce');
  for (const x of [109, 266, 423]) {
    roundedWindow(ctx, x, 307, 128, 121, '#558876', '#274f46');
    box(ctx, x + 63, 329, 5, 94, '#7a9c87');
  }
  awning(ctx, 97, 279, 469, '#398874', '#fff0cd');
  box(ctx, 79, 432, 506, 12, '#9aab8b', 3);
  for (const [x, y] of [[65, 395], [111, 395], [85, 420], [131, 420]]) crate(ctx, x, y);
}

function roundedWindow(ctx, x, y, w, h, border, interior) {
  box(ctx, x, y, w, h, border, [w / 2, w / 2, 1, 1]);
  box(ctx, x + 6, y + 6, w - 12, h - 9, interior, [(w - 12) / 2, (w - 12) / 2, 1, 1]);
}

function awning(ctx, x, y, w, dark, light) {
  const stripe = w / 11;
  for (let column = 0; column < 11; column += 1) {
    const left = x + column * stripe;
    const color = column % 2 ? light : dark;
    shape(ctx, color, [[left + 5, y], [left + stripe + 5, y], [left + stripe, y + 31], [left, y + 31]]);
    box(ctx, left, y + 29, stripe, 10, color, [0, 0, 5, 5]);
  }
}

function jacaranda(ctx, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  shape(ctx, '#71645b', [[-6, 0], [-3, -80], [-20, -114], [-13, -115], [3, -87], [21, -118], [27, -117], [9, -77], [7, 0]]);
  oval(ctx, -39, -111, 34, 25, '#9880ad');
  oval(ctx, 35, -121, 34, 26, '#a788bc');
  oval(ctx, -3, -141, 47, 34, '#ae91bd');
  oval(ctx, -21, -153, 27, 19, '#c7a8d0');
  oval(ctx, 31, -144, 23, 16, '#ba9ace');
  for (const [px, py] of [[-40, -14], [-24, -5], [24, -12], [39, -5]]) oval(ctx, px, py, 5, 2, '#9874ad');
  ctx.restore();
}

function bellasArtes(ctx, x) {
  ctx.save();
  ctx.translate(x, 0);
  const marble = '#fff1df';
  const trim = '#dfcdb6';
  const glass = '#728380';
  oval(ctx, 0, 260, 113, 103, '#ba6843');
  oval(ctx, 0, 258, 94, 98, '#e89d55');
  oval(ctx, 0, 258, 67, 98, '#f9c270');
  oval(ctx, 0, 258, 27, 98, '#ec9e51');
  box(ctx, -10, 140, 20, 29, '#b27a56', 4);
  oval(ctx, 0, 139, 13, 7, '#e5b679');
  oval(ctx, -179, 300, 51, 48, '#d69559');
  oval(ctx, 179, 300, 51, 48, '#d69559');
  box(ctx, -246, 302, 492, 119, marble, 6);
  box(ctx, -255, 300, 510, 11, trim, 3);
  box(ctx, -114, 261, 228, 157, marble, 17);
  box(ctx, -123, 261, 246, 10, trim, 4);
  for (const offset of [-187, -137, 137, 187]) {
    roundedWindow(ctx, offset - 13, 329, 27, 55, '#efddc3', glass);
  }
  for (const offset of [-68, 0, 68]) {
    roundedWindow(ctx, offset - 24, 303, 48, 111, '#e4d0b8', '#536b68');
    box(ctx, offset - 3, 329, 6, 76, '#dacaad');
    box(ctx, offset - 16, 357, 32, 4, '#dacaad');
  }
  for (const offset of [-107, -37, 32, 100]) {
    box(ctx, offset, 297, 8, 113, '#f9e9d6', 3);
    box(ctx, offset - 2, 294, 12, 8, trim, 2);
  }
  box(ctx, -256, 413, 512, 9, trim, 3);
  box(ctx, -272, 422, 544, 8, '#f5e2c9', 3);
  box(ctx, -287, 430, 574, 7, trim, 3);
  ctx.restore();
}

function angel(ctx, x) {
  ctx.save();
  ctx.translate(x, 0);
  const stone = '#c5a98a';
  const highlight = '#e5ccab';
  const gold = '#bc873d';
  for (const [w, y] of [[189, 427], [151, 414], [114, 401]]) {
    box(ctx, -w / 2, y, w, 12, y === 414 ? highlight : stone, 2);
  }
  box(ctx, -45, 351, 90, 51, '#c4a88b', 4);
  box(ctx, -32, 357, 64, 37, highlight, 3);
  box(ctx, -17, 164, 34, 190, stone, 3);
  box(ctx, -13, 173, 5, 171, highlight);
  box(ctx, 6, 173, 4, 171, '#af9276');
  for (const y of [163, 171, 339, 347]) box(ctx, -23, y, 46, 6, highlight, 2);
  oval(ctx, -35, 356, 14, 20, '#809185');
  oval(ctx, 35, 356, 14, 20, '#809185');
  shape(ctx, '#d7a64c', [[-2, 133], [-32, 120], [-46, 95], [-25, 98], [-9, 109], [0, 124]]);
  shape(ctx, gold, [[1, 130], [20, 109], [47, 92], [42, 116], [27, 137], [12, 142]]);
  shape(ctx, '#edc267', [[-6, 123], [8, 121], [10, 139], [22, 155], [-15, 155], [-8, 138]]);
  oval(ctx, 2, 116, 7, 8, '#e9b958');
  shape(ctx, '#d7a64c', [[2, 125], [-5, 125], [-14, 98], [-21, 87], [-14, 84], [-5, 97]]);
  oval(ctx, -18, 82, 7, 4, '#a77535');
  box(ctx, -16, 154, 32, 10, '#947957', 3);
  ctx.restore();
}

function planter(ctx, x, y) {
  oval(ctx, x, y, 23, 5, '#183b3528');
  oval(ctx, x - 10, y - 39, 9, 15, '#668a62');
  oval(ctx, x + 10, y - 43, 9, 15, '#80a373');
  oval(ctx, x, y - 52, 9, 15, '#497b63');
  shape(ctx, '#b76b52', [[x - 15, y - 26], [x + 15, y - 26], [x + 10, y], [x - 10, y]]);
}

function restaurant(ctx) {
  ctx.save();
  ctx.translate(restaurantX, 0);
  box(ctx, 237, 218, 440, 222, '#e6ad76', 6);
  box(ctx, 224, 214, 465, 20, '#b66c54', 5);
  box(ctx, 246, 320, 423, 119, '#d59365', 3);
  box(ctx, 326, 252, 260, 53, '#fff0cf', 4);
  title(ctx, 'Tu restaurante', 456, 279, 30, '#783f36');
  box(ctx, 369, 345, 110, 95, '#754f44', 5);
  box(ctx, 380, 355, 88, 85, '#293e38', 4);
  for (const [x, w] of [[261, 83], [518, 121]]) {
    box(ctx, x, 349, w, 59, '#754f44', 4);
    box(ctx, x + 8, 357, w - 16, 43, '#f5d99b', 2);
    box(ctx, x + w / 2, 356, 5, 45, '#754f44');
  }
  awning(ctx, 247, 307, 418, '#b66251', '#f4dfae');
  jacaranda(ctx, 166, 439, 0.83);
  planter(ctx, 279, 443);
  planter(ctx, 650, 443);
  box(ctx, 357, 438, 138, 9, '#a57561', 2);
  ctx.restore();
}

function wheel(ctx, x, angle) {
  ctx.save();
  ctx.translate(x, 0);
  ctx.rotate(angle);
  oval(ctx, 0, 0, 20, 20, '#183b35');
  oval(ctx, 0, 0, 10, 10, '#d8e1d1');
  box(ctx, -8, -2, 16, 4, '#809a8f', 2);
  box(ctx, -2, -8, 4, 16, '#809a8f', 2);
  ctx.restore();
}

function truck(ctx, x, y, angle, loaded) {
  ctx.save();
  ctx.translate(x, y);
  oval(ctx, 105, 19, 120, 12, '#183b3533');
  if (loaded) {
    crate(ctx, 20, -76);
  }
  box(ctx, 0, -59, 146, 53, '#3ebc9c', 7);
  shape(ctx, '#218a78', [[118, -12], [118, -67], [133, -113], [178, -113], [200, -77], [220, -62], [222, -14], [216, -7], [118, -7]]);
  shape(ctx, '#dff0e6', [[139, -102], [171, -102], [188, -74], [132, -74]]);
  box(ctx, 146, -104, 4, 32, '#218a78');
  box(ctx, 156, -63, 19, 5, '#184f48', 3);
  box(ctx, 5, -48, 101, 29, '#dff5dd', 4);
  title(ctx, 'VegyFresh', 56, -33, 14, '#18574a');
  box(ctx, 203, -47, 19, 12, '#ffdc94', 3);
  box(ctx, 0, -44, 6, 16, '#bb5443', 2);
  box(ctx, 0, -11, 224, 7, '#1c655b', 2);
  wheel(ctx, 40, angle);
  wheel(ctx, 178, angle);
  ctx.restore();
}

function person(ctx, x, y, stride, shirt) {
  oval(ctx, x, y, 17, 5, '#183b3530');
  shape(ctx, '#314f49', [[x - 10, y - 27], [x + 9, y - 27], [x + 10 + stride, y], [x + 2 + stride, y],
    [x, y - 17], [x - 2 - stride, y], [x - 10 - stride, y]]);
  box(ctx, x - 13, y - 60, 26, 36, shirt, 8);
  oval(ctx, x, y - 71, 10, 12, '#a9684e');
  box(ctx, x - 12, y - 83, 24, 9, '#354b3b', 4);
  box(ctx, x + 4, y - 77, 11, 3, '#354b3b', 1);
}

function city(ctx, left, right) {
  street(ctx, left, right);
  for (const [x, top, w] of [[1505, 96, 62], [2340, 125, 83], [2570, 110, 87]]) {
    if (x + w > left && x < right) tower(ctx, x, top, w);
  }
  for (const [x, top, w, color] of buildings) {
    if (x + w > left && x < right) building(ctx, x, top, w, color);
  }
  if (left < 585 && right > 65) shop(ctx);
  if (left < palaceX + 290 && right > palaceX - 290) bellasArtes(ctx, palaceX);
  if (left < monumentX + 95 && right > monumentX - 95) angel(ctx, monumentX);
  if (left < restaurantX + 690 && right > restaurantX + 145) restaurant(ctx);

  for (const [x, size] of [[-62, 0.83], [620, 0.75], [1014, 0.83], [1683, 0.87], [2170, 0.81],
    [2374, 1], [2636, 0.84], [2935, 0.92], [3140, 0.78], [3970, 0.85], [4290, 0.89]]) {
    if (x + 75 > left && x - 75 < right) jacaranda(ctx, x, 441, size);
  }
  for (const x of [43, 790, 1073, 1659, 1982, 2310, 2724, 3096, 3447, 4101]) {
    if (x + 32 > left && x - 12 < right) streetlamp(ctx, x);
  }
}

function loadOrder(ctx, time) {
  const x = glide(time, 200, 1760, 142, 224) - glide(time, 2450, 3650, 0, 65);
  const y = glide(time, 3200, 3650, 467, 445);
  person(ctx, x, y, Math.sin((x - 142) / 7) * 7, '#e1af63');
  if (time < 2450) {
    const hand = x + 10;
    crate(ctx, glide(time, 1760, 2450, hand, shopTruckX + 20), glide(time, 1760, 2450, 423, truckY - 76));
  }
}

function deliverOrder(ctx, time) {
  const door = restaurantX + 424;
  const courier = glide(time, walkTime, handoffTime, restaurantTruckX + 23, door - 43);
  const roadY = glide(time, walkTime, handoffTime, truckY + 17, 449);
  const stride = Math.sin((courier - restaurantTruckX - 23) / 7) * Math.sin(Math.PI * progress(time, walkTime, handoffTime)) * 9;
  person(ctx, courier, roadY, stride, '#4d9b8a');
  const carryX = glide(time, pickupTime, walkTime, restaurantTruckX + 20, restaurantTruckX + 36);
  const carryY = glide(time, pickupTime, walkTime, truckY - 76, truckY - 22);
  const carriedX = carryX + courier - restaurantTruckX - 23;
  const carriedY = carryY + roadY - truckY - 17;
  crate(ctx, glide(time, handoffTime, deliveredTime, carriedX, door - 20),
    glide(time, handoffTime, deliveredTime, carriedY, 397));
}

function drawRoute(ctx, width, time) {
  const truckX = glide(time, departureTime, arrivalTime, shopTruckX, restaurantTruckX);
  const lead = Math.min(154, width * 0.22);
  const left = truckX + lead - width / 2;
  const right = left + width;

  sky(ctx, width, left);
  ctx.save();
  ctx.translate(-left, 0);
  city(ctx, left, right);
  if (right > restaurantX + 360) person(ctx, restaurantX + 424, 439, 0, '#ad6453');
  truck(ctx, truckX, truckY, (truckX - shopTruckX) / 20, time >= 2450 && time < pickupTime);
  if (left < 250) loadOrder(ctx, time);
  if (time >= pickupTime) deliverOrder(ctx, time);
  ctx.restore();
}

function start(figure) {
  const canvas = figure.querySelector('[data-reparto-canvas]');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const toggle = figure.querySelector('[data-reparto-toggle]');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let visible = !('IntersectionObserver' in window);
  let running = !reducedMotion.matches;
  let elapsed = 0;
  let previous;
  let frame;

  function render() {
    const scale = canvas.height / sceneHeight;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawRoute(ctx, canvas.width / scale, elapsed);
  }

  function update() {
    const action = running ? 'Pausar' : elapsed === duration ? 'Repetir' : elapsed ? 'Continuar' : 'Reproducir';
    toggle.toggleAttribute('data-playing', running);
    toggle.setAttribute('aria-label', `${action} animación`);
    if (!running || !visible || document.hidden) {
      if (frame !== undefined) window.cancelAnimationFrame(frame);
      frame = undefined;
      previous = undefined;
    } else if (frame === undefined) {
      frame = window.requestAnimationFrame(tick);
    }
  }

  function tick(now) {
    frame = undefined;
    elapsed = Math.min(duration, elapsed + (previous === undefined ? 0 : now - previous));
    previous = now;
    render();
    if (elapsed === duration) {
      running = false;
      update();
    } else {
      frame = window.requestAnimationFrame(tick);
    }
  }

  toggle.addEventListener('click', () => {
    if (elapsed === duration) elapsed = 0;
    running = !running;
    update();
  });

  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) {
      running = false;
      update();
    }
  });

  document.addEventListener('visibilitychange', update);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    }).observe(figure);
  }

  function resize() {
    const density = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(canvas.clientWidth * density);
    const height = Math.round(canvas.clientHeight * density);
    if (width > 0 && height > 0 && (width !== canvas.width || height !== canvas.height)) {
      canvas.width = width;
      canvas.height = height;
    }
    render();
  }

  canvas.hidden = false;
  figure.querySelector('[data-reparto-poster]').hidden = true;
  resize();
  if ('ResizeObserver' in window) {
    new window.ResizeObserver(resize).observe(canvas);
  } else {
    window.addEventListener('resize', resize);
  }
  toggle.hidden = false;
  update();
}

document.querySelectorAll('[data-reparto]').forEach(start);
