import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

const output = process.argv[2];
const front = join(output, 'src/store-front');
const require = createRequire(join(front, 'package.json'));
const { chromium } = require('playwright');
const { products, trials } = JSON.parse(readFileSync(join(output, 'cases.json')));
const now = () => performance.timeOrigin + performance.now();
const save = (file, data) => writeFileSync(join(output, file), JSON.stringify(data) + '\n', { flag: 'wx', mode: 0o600 });
const items = [{ productId: 1, quantity: 2, price: 9.99 }];
const viewport = { width: 1280, height: 720 };
const assets = new Set(readdirSync(join(front, 'dist'), { recursive: true }));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.ico': 'image/x-icon' };

async function fixture(trial) {
  const traffic = [];
  const server = createServer(async (request, response) => {
    const entry = { method: request.method, path: request.url, received: now() };
    traffic.push(entry);
    const body = [];
    for await (const part of request) body.push(part);
    if (body.length) entry.body = Buffer.concat(body).toString();
    const file = request.url === '/' ? 'index.html' : request.url.slice(1);
    const direct = trial.class === 'direct';
    response.setHeader('Cache-Control', 'no-store');
    if (!direct && request.method === 'GET' && request.url === '/api/products') {
      if (trial.case === 'slow') await wait(2500);
      const data = structuredClone(products);
      if (trial.case === 'wrong-id') data.at(-1).id = 99;
      response.setHeader('Content-Type', 'application/json');
      response.end(JSON.stringify(data));
    } else if (request.method === 'POST' && request.url === (direct ? '/' : '/api/orders')) {
      response.statusCode = trial.status;
      response.end();
    } else if (!direct && request.method === 'GET' && assets.has(file) && types[extname(file)]) {
      response.setHeader('Content-Type', types[extname(file)]);
      response.end(readFileSync(join(front, 'dist', file)));
    } else {
      response.statusCode = 404;
      response.end();
    }
    entry.status = response.statusCode;
    entry.sent = now();
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  return { server, traffic, origin: 'http://127.0.0.1:' + server.address().port };
}

function observe(count) {
  const sample = window.clientObservation = { navigation: performance.timeOrigin, empty: localStorage.length === 0 };
  document.addEventListener('click', event => {
    if (event.isTrusted && event.target.closest('.checkout-button'))
      sample.click = performance.timeOrigin + event.timeStamp;
  }, true);
  requestAnimationFrame(function frame() {
    const cards = Array.from(document.querySelectorAll('.product-card'), card => ({
      name: card.querySelector('h2').innerText,
      price: card.querySelector('.price').innerText,
      bottom: card.getBoundingClientRect().bottom,
      visible: ['h2', '.price'].every(selector => {
        const element = card.querySelector(selector);
        return element.getBoundingClientRect().height > 0 && element.checkVisibility({ visibilityProperty: true, opacityProperty: true });
      }),
    }));
    if (cards.length !== count || cards.some(card => !card.visible)) return requestAnimationFrame(frame);
    sample.cards = cards;
    const first = performance.timeOrigin + performance.now();
    requestAnimationFrame(() => { sample.frame = [first, performance.timeOrigin + performance.now()]; });
  });
}

async function catalog(page, origin) {
  const [response] = await Promise.all([
    page.waitForResponse(r => r.url() === origin + '/api/products' && r.request().method() === 'GET'),
    page.goto(origin + '/', { waitUntil: 'domcontentloaded' }),
    page.waitForEvent('request', r => r.url() === origin + '/api/products'),
  ]);
  const payload = await response.json();
  await page.waitForFunction(() => Boolean(window.clientObservation.frame));
  const sample = await page.evaluate(url => {
    const [request] = performance.getEntriesByName(url, 'resource');
    return { ...window.clientObservation, fetchStart: performance.timeOrigin + request.fetchStart,
      responseEnd: performance.timeOrigin + request.responseEnd };
  }, response.url());
  const valid = response.status() === 200 && payload.length === products.length &&
    products.every(({ id, name, price }, i) => id === payload[i].id && name === payload[i].name &&
      price === payload[i].price && sample.cards[i].visible && sample.cards[i].name === name && sample.cards[i].price === String(price));
  return { ...sample, payload, valid, status: response.status() };
}

async function prepare(page, origin) {
  const setup = await catalog(page, origin);
  assert.ok(setup.empty && setup.valid);
  const card = page.locator('.product-card').first();
  await card.locator('.quantity-input').fill('2');
  await card.getByRole('button', { name: 'Add to Cart' }).click();
  await page.locator('a[href="/cart"]').click();
  const cart = page.locator('.cart-item');
  assert.equal(await cart.count(), 1);
  assert.equal(await cart.locator('a').getAttribute('href'), '/product/1');
  assert.equal(await cart.locator('a').innerText(), products[0].name);
  assert.equal(await cart.locator('input').inputValue(), '2');
  assert.equal(await cart.locator('.price').innerText(), '9.99');
  assert.equal(await cart.locator('.total').innerText(), '19.98');
  const button = page.getByRole('button', { name: 'Proceed to Checkout' });
  await button.scrollIntoViewIfNeeded();
  const box = await button.boundingBox();
  return { ...setup, ready: now(), x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function run(test, windowMs) {
  const { trial, page, origin, setup } = test;
  const start = windowMs + trial.offset / 1e6;
  const observed = test.observed = {};
  try {
    const order = trial.class === 'direct' ? { customerId: randomUUID(), items } : null;
    await wait(Math.max(0, start - now()));
    if (trial.class === 'product') {
      const result = await catalog(page, origin);
      Object.assign(observed, result, { launch: result.navigation });
      if (result.valid) observed.result = result.frame;
      else observed.terminal = true;
      if (trial.case === 'catalog') {
        await page.screenshot({ path: join(output, 'catalog.png'), fullPage: true });
        await page.locator('.product-card h2').first().click();
        await page.locator('.product-detail').waitFor();
        observed.warmDetail = { at: now(), path: new URL(page.url()).pathname };
      }
    } else if (trial.class === 'checkout') {
      page.once('dialog', async dialog => {
        observed.dialog = { at: now(), message: dialog.message(), type: dialog.type() };
        await dialog.accept();
      });
      const [response] = await Promise.all([
        page.waitForResponse(r => r.url() === origin + '/api/orders' && r.request().method() === 'POST'),
        page.waitForEvent('dialog'),
        page.mouse.click(setup.x, setup.y),
      ]);
      observed.launch = await page.evaluate(() => window.clientObservation.click);
      observed.order = response.request().postDataJSON();
      observed.body = await response.text();
      observed.status = response.status();
      const timing = response.request().timing();
      observed.post = timing.startTime;
      observed.headers = timing.startTime + timing.responseStart;
      assert.deepEqual(observed.order.items, items);
      assert.match(observed.order.customerId, /^[0-9]{1,10}$/);
      if (observed.status === 201 && observed.dialog.type === 'alert' && observed.dialog.message === 'Order submitted successfully')
        observed.result = Math.max(observed.headers, observed.dialog.at);
      else observed.terminal = true;
    } else {
      observed.order = order;
      const options = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(order),
        redirect: 'error' };
      observed.launch = now();
      const response = await fetch(origin + '/', options);
      observed.headers = now();
      observed.status = response.status;
      observed.body = await response.text();
      if (observed.status === 201) observed.result = observed.headers;
      else observed.terminal = true;
    }
    observed.clockDifferenceMs = Date.now() - now();
  } catch (error) {
    observed.error = error.message;
  }
}

const warning = setInterval(() => console.warn('Warning. The browser check is still in progress.'), 180000).unref();
const browser = await chromium.launch({ channel: 'chrome', headless: true, timeout: 0, args: ['--disable-background-networking', '--disable-component-update'] });
const tests = [];
try {
  for (const trial of trials) {
    const test = { trial, ...await fixture(trial) };
    tests.push(test);
    if (trial.class === 'direct') continue;
    const context = await browser.newContext({ viewport, serviceWorkers: 'block' });
    await context.route('**/*', route => new URL(route.request().url()).origin === test.origin ? route.continue() : route.abort());
    const page = test.page = await context.newPage();
    page.setDefaultTimeout(0);
    await page.addInitScript(observe, products.length);
    if (trial.class === 'checkout') test.setup = await prepare(page, test.origin);
  }
  const windowMs = Math.ceil((now() + 3000) / 60000) * 60000;
  save('window.json', { windowMs, browser: browser.version(), playwright: require('playwright/package.json').version, viewport });
  await Promise.all(tests.map(test => run(test, windowMs)));
  save('measurements.json', tests.map(({ trial, observed, setup, traffic }) => ({ trial, observed, setup, traffic })));
} finally {
  for (const test of tests) test.server.close();
  await browser.close();
  clearInterval(warning);
}
