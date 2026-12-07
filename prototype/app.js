"use strict";

const screen = document.getElementById("screen");
const navigation = document.getElementById("navigation");
const roleSelect = document.getElementById("role");
const notice = document.getElementById("notice");
const money = (amount) => new Intl.NumberFormat("ru-KZ").format(amount) + " ₸";
const h = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[c]);
const ACTORS = { buyer: 1, picker: 6, courier: 8 };
const STA = {
  picking: "Собираем заказ", waiting: "Нужен ответ по замене", ready: "Заказ собран",
  en_route: "Курьер в пути", delivered: "Заказ доставлен", cancelled: "Заказ отменён",
};
const VIEW = { buyer: "catalog", picker: "orders", courier: "orders" };
const cart = new Map();
let catalog = [];
let role = "buyer";
let view = "catalog";
let category = "";
let search = "";
let address = null;
let order = null;
let orderList = [];
let addresses = [];
let busy = false;
let noticeTimer;

function showNotice(text, problem = false) {
  notice.hidden = false;
  notice.classList.toggle("error", problem);
  notice.textContent = text;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { notice.hidden = true; }, 4200);
}

async function api(path, body) {
  const response = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    headers: { "X-Demo-Actor": String(ACTORS[role]), ...(body && { "Content-Type": "application/json" }) },
    ...(body && { body: JSON.stringify(body) }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Сервер не ответил.");
  return data;
}

const product = (id) => catalog.find((item) => item.id === id);
const count = () => [...cart.values()].reduce((sum, value) => sum + value, 0);
const subtotal = () => [...cart].reduce((sum, [id, quantity]) => sum + product(id).price_kzt * quantity, 0);
const photo = (key) => '<span class="picture" aria-hidden="true" data-food="' + h(key) + '"></span>';
const action = (name, label, css = "line", extra = "") => '<button type="button" class="button ' + css +
  '" data-action="' + name + '" ' + extra + ">" + h(label) + "</button>";
const heading = (title, detail) => '<div class="section-head"><h1>' + h(title) +
  "</h1>" + (detail ? "<p>" + h(detail) + "</p>" : "") + "</div>";

function nav() {
  const items = role === "buyer" ? [
    ["catalog", "Каталог"], ["cart", "Корзина" + (count() ? " · " + count() : "")], ["orders", "Доставка"],
  ] : [["orders", role === "picker" ? "Очередь сборки" : "Доставки"]];
  const current = view === "order" ? "orders" : view === "checkout" ? "cart" : view;
  navigation.innerHTML = items.map(([id, label]) => '<button class="nav" data-action="' + id + '"' +
    (current === id ? ' aria-current="page"' : "") + ">" + h(label) + "</button>").join("");
}

function productGrid() {
  const words = search.trim().toLowerCase();
  const priority = [1, 3, 5, 2, 4, 6, 9, 10, 7, 8];
  const items = priority.map(product).filter((p) => p && (!category || p.category === category) &&
    (p.name + " " + p.category).toLowerCase().includes(words));
  return items.map((p) =>
    '<article class="product">' + photo(p.photo) + '<div><h3>' + h(p.name) + '</h3><p class="subtle">' +
    h(p.pack) + '</p><strong class="money">' + money(p.price_kzt) + "</strong>" +
    action(p.available ? "add" : "noop", p.available ? "+ В корзину" : "Нет в наличии", "dark",
      'data-id="' + p.id + '" aria-label="' + h(p.available ? "В корзину: " + p.name : p.name + " закончился") + '"' +
      (!p.available ? " disabled" : "")) + "</div></article>").join("") ||
    '<p class="subtle">По этим условиям ничего не найдено.</p>';
}

function catalogScreen() {
  const options = [...new Set(catalog.map((p) => p.category))];
  return '<section class="hero"><h1>Продукты за 15 минут</h1>' + action("browse", "К каталогу →", "lime") +
    '</section><section id="catalog-heading" tabindex="-1"><div class="toolbar"><h2>Каталог</h2><div class="filters">' +
    '<select id="category" aria-label="Категория"><option value="">Все товары</option>' + options.map((name) =>
      '<option value="' + h(name) + '"' + (category === name ? " selected" : "") + ">" + h(name) + "</option>").join("") +
    '</select><input id="search" type="search" aria-label="Поиск по каталогу" placeholder="Поиск по каталогу" value="' + h(search) +
    '"></div></div><div class="products" id="products">' + productGrid() + "</div></section>";
}

function totalCard(button, label) {
  const total = money(subtotal());
  return '<aside class="summary"><h2>Итого по заказу</h2><dl><div><dt>Товары (' + count() + ')</dt><dd>' + total +
    '</dd></div><div><dt>Доставка</dt><dd>0 ₸</dd></div><div class="total"><dt>Итого</dt><dd class="money">' + total +
    '</dd></div></dl>' + action(button, label, "lime", !count() || (button === "place" && !address) ? "disabled" : "") + "</aside>";
}

function cartScreen() {
  const rows = [...cart].map(([id, quantity]) => {
    const p = product(id);
    return '<article class="item">' + photo(p.photo) + '<div class="grow"><h3>' + h(p.name) +
      '</h3><p class="subtle">' + h(p.pack) + '</p></div><strong>' + money(p.price_kzt * quantity) +
      '</strong><div class="stepper">' + action("minus", "−", "line", 'data-id="' + id + '" aria-label="Уменьшить ' + h(p.name) + '"') +
      "<span>" + quantity + "</span>" + action("plus", "+", "line", 'data-id="' + id + '" aria-label="Увеличить ' +
      h(p.name) + '"') + "</div></article>";
  });
  return heading("Корзина") + (count() ? '<div class="split"><div class="stack">' + rows.join("") +
    '<div>' + action("catalog", "← Продолжить покупки") + "</div></div>" + totalCard("checkout", "Оформить заказ") + "</div>" :
    '<div class="empty"><p>В корзине пока ничего нет.</p>' + action("catalog", "К каталогу", "dark") + "</div>");
}

function checkoutScreen() {
  return heading("Оформление заказа") + '<div class="split"><div class="summary checkout-form"><label>Адрес доставки' +
    '<select id="address"><option value="">Выберите адрес</option>' + addresses.map((a) =>
      '<option value="' + a.id + '"' + (a.id === address ? " selected" : "") + ">" + h(a.label) + "</option>").join("") +
    '</select></label><p class="subtle">Учебный заказ будет передан сборщику сразу после подтверждения.</p><div>' +
    action("cart", "← В корзину") + '</div></div>' + totalCard("place", "Подтвердить заказ") + "</div>";
}

function ordersScreen() {
  const title = role === "buyer" ? "Мои заказы" : role === "picker" ? "Очередь сборки" : "Доставки";
  if (!orderList.length) return heading(title) + '<div class="empty"><p>Здесь пока нет заказов.</p>' +
    (role === "buyer" ? action("catalog", "К каталогу", "dark") : action("orders", "Обновить очередь")) + "</div>";
  return heading(title) + '<div class="stack">' + orderList.map((item) => '<article class="tile">' +
    '<div class="grow"><h3>Заказ №' + item.id + '</h3><p class="subtle">' + h(STA[item.status]) + "</p></div><strong>" +
    money(item.subtotal_kzt) + "</strong>" + action("open-order", "Открыть", "line", 'data-id="' + item.id + '"') + "</article>").join("") + "</div>";
}

function offerScreen(offer) {
  const original = order.lines.find((line) => line.id === offer.line_id);
  const difference = (offer.price_kzt - original.original_price_kzt) * original.quantity;
  function card(item, price, label, accent) {
    return '<article class="offer-card' + (accent ? " highlight" : "") + '">' + photo(item.photo) +
      '<div><span class="label">' + label + "</span><h2>" + h(item.name) + '</h2><p class="subtle">' + h(item.pack) +
      ' × ' + original.quantity + '</p><strong class="money">' + money(price * original.quantity) + "</strong></div></article>";
  }
  const id = 'data-id="' + offer.id + '"';
  return heading(offer.substitute_id ? "Предложена замена" : "Товар закончился",
    "Заказ №" + order.id + " • " + (offer.substitute_id ? "Проверьте товар и разницу в цене." : "Подходящего аналога сейчас нет.")) +
    '<div class="compare">' + card(original, original.original_price_kzt, "Исходный товар", false) +
    (offer.substitute_id ? '<span class="arrow" aria-hidden="true">→</span>' + card(offer, offer.price_kzt, "Замена", true) : "") +
    "</div>" + (offer.substitute_id ? '<p class="difference">Разница за позицию ' + (difference > 0 ? "+" : "") + money(difference) + "</p>" : "") +
    '<div class="row-actions">' + (offer.substitute_id ? action("accept", "Принять замену", "lime", id) : "") +
    action("reject", "Убрать товар", "line", id) + "</div>";
}

function pickerScreen() {
  return heading(STA[order.status], "Заказ №" + order.id + " • " + order.address) + '<div class="stack">' +
    order.lines.map((line) => {
      const replacement = order.offers.find((offer) => offer.line_id === line.id && offer.status === "accepted");
      const detail = {reserved: "В листе сборки", missing: "Ждём покупателя", replaced: "Замена согласована", removed: "Убрано из заказа"};
      return '<article class="item">' + photo(replacement?.photo ?? line.photo) + '<div class="grow"><h3>' +
        h(replacement?.name ?? line.name) + ' × ' + line.quantity + '</h3><p class="subtle">' + h(detail[line.status]) + '</p></div>' +
        (order.status === "picking" && line.status === "reserved"
          ? action("missing", "Нет в наличии", "line", 'data-id="' + line.id + '" aria-label="Нет в наличии: ' + h(line.name) + '"') : "") +
        "</article>";
    }).join("") + '</div><div class="row-actions">' + (order.status === "picking" ? action("ready", "Заказ собран", "lime") : "") +
    action("refresh", "Обновить") + action("orders", "← К очереди") + "</div>";
}

function trackingScreen() {
  const milestones = ["Заказ оформлен", "Собираем товары", "Заказ собран", "Курьер в пути", "Доставлено"];
  const index = ({ picking: 1, waiting: 1, ready: 2, en_route: 3, delivered: 4, cancelled: -1 })[order.status];
  const timeline = index === -1 ? '<p class="subtle">После удаления товара в заказе не осталось позиций.</p>' :
    '<ol class="timeline">' + milestones.map((label, step) => '<li class="' + (step === index ? "current" : step < index ? "done" : "") +
      '"' + (step === index ? ' aria-current="step"' : "") + '><span class="dot" aria-hidden="true"></span>' + label + "</li>").join("") + "</ol>";
  return heading(STA[order.status], "Заказ №" + order.id + " • " + order.address + " • " + money(order.subtotal_kzt)) +
    '<div class="tracking"><div>' + timeline + '<div class="row-actions">' +
    (role === "courier" && ["ready","en_route"].includes(order.status)
      ? action("advance", order.status === "ready" ? "Забрать заказ" : order.step === 2 ? "Отметить доставку" : "Следующая точка", "lime") : "") +
    action("refresh", "Обновить") + action("orders", "← К заказам") + '</div></div>' +
    '<div class="map-wrap"><canvas width="650" height="315" id="map" role="img" aria-label="Учебная схема маршрута. Точка ' +
    (order.step === null ? "ещё не отмечена" : order.step + 1 + " из 4") +
    '"></canvas><p class="subtle">Учебная карта • ' +
    (order.step === null ? "Курьер ещё не выехал" : "Отмечена точка " + (order.step + 1) + " из 4") + "</p></div></div>";
}

function drawMap() {
  const canvas = document.getElementById("map");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#e9e5d8";
  ctx.fillRect(0, 0, 650, 315);
  ctx.fillStyle = "#d4e4b4";
  for (const [x,y,w,d] of [[42,36,76,48],[156,226,98,56],[399,56,110,42],[523,202,96,66],[302,167,56,37]]) {
    ctx.fillRect(x, y, w, d);
  }
  function path(points, color, width) {
    ctx.beginPath();
    points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = "round";
    ctx.stroke();
  }
  for (let i = -100; i < 670; i += 57) path([[i,0],[i+105,315]], "#fffdf6", 5);
  for (let i = 12; i < 410; i += 46) path([[0,i],[650,i-85]], "#fffdf6", 5);
  const points = [[112,239],[265,177],[386,152],[546,79]];
  path([points[0],[186,214],points[1],[292,198],points[2],[430,148],[464,109],points[3]], "#276445", 5);
  for (let i=0;i<points.length;i++) {
    const [x,y] = points[i];
    ctx.beginPath();
    ctx.arc(x, y, i === order.step ? 13 : 7, 0, Math.PI * 2);
    ctx.fillStyle = i === order.step ? "#153d2d" : "#fffdf6";
    ctx.fill();
    ctx.strokeStyle = i === order.step ? "#d4f17b" : "#276445";
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}

function render() {
  nav();
  const pending = order?.offers.find((item) => item.status === "pending");
  const screens = { catalog: catalogScreen, cart: cartScreen, checkout: checkoutScreen, orders: ordersScreen };
  screen.innerHTML = view === "order"
    ? role === "buyer" && pending ? offerScreen(pending) : role === "picker" ? pickerScreen() : trackingScreen()
    : screens[view]();
  drawMap();
}

async function openView(target, id = order?.id) {
  if (target === "catalog" || target === "cart") catalog = await api("catalog");
  if (target === "checkout") {
    addresses = await api("addresses");
    if (!addresses.some((entry) => entry.id === address)) address = addresses[0]?.id ?? null;
  }
  if (target === "orders") orderList = await api("orders");
  if (target === "order") order = await api("orders/" + id);
  view = target;
  render();
  screen.focus();
  window.scrollTo(0, 0);
}

async function run(callback) {
  if (busy) return;
  busy = true;
  roleSelect.disabled = true;
  screen.setAttribute("aria-busy", "true");
  try { await callback(); } catch (error) { showNotice(error.message, true); }
  finally {
    busy = false;
    screen.removeAttribute("aria-busy");
    roleSelect.value = role;
    roleSelect.disabled = false;
  }
}

function adjust(id, change) {
  const p = product(id);
  const value = (cart.get(id) || 0) + change;
  if (change > 0 && value > Math.min(p.available, 20)) return showNotice("Доступное количество уже в корзине.", true);
  if (value > 0) cart.set(id, value);
  else cart.delete(id);
  if (view === "catalog") {
    nav();
    showNotice(p.name + " добавлен в корзину.");
  } else {
    render();
    const control = screen.querySelector('[data-id="' + id + '"][data-action="' + (change < 0 ? "minus" : "plus") + '"]');
    (control || screen).focus();
  }
}

document.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button || button.disabled || busy) return;
  const name = button.dataset.action;
  const id = Number(button.dataset.id);
  if (name === "browse") {
    const heading = document.getElementById("catalog-heading");
    heading.focus();
    heading.scrollIntoView({ block: "start" });
    return;
  }
  if (["add","plus","minus"].includes(name)) return adjust(id, name === "minus" ? -1 : 1);
  run(async () => {
    if (name === "home") return openView(VIEW[role]);
    if (["catalog","cart","checkout","orders"].includes(name)) return openView(name);
    if (name === "open-order") return openView("order", id);
    if (name === "refresh") return openView("order");
    if (name === "place") {
      order = await api("orders", { address_id: address, items: [...cart].map(([product_id, quantity]) => ({ product_id, quantity })) });
      cart.clear();
      return openView("order");
    }
    const operations = { missing: ["missing", { line_id: id }], accept: ["reply", {offer_id:id, accept:true}],
      reject: ["reply", {offer_id:id, accept:false}], ready: ["ready", {}], advance: ["advance", {}] };
    if (operations[name]) {
      const [endpoint, body] = operations[name];
      order = await api("orders/" + order.id + "/" + endpoint, body);
      render();
      screen.focus();
    }
  });
});
roleSelect.addEventListener("change", () => {
  const selected = roleSelect.value;
  run(async () => {
    const oldRole = role;
    role = selected;
    try { await openView(VIEW[role]); } catch (error) { role = oldRole; throw error; }
  });
});
screen.addEventListener("input", (event) => {
  if (event.target.id === "search") search = event.target.value;
  else if (event.target.id === "category") category = event.target.value;
  else if (event.target.id === "address") {
    address = Number(event.target.value) || null;
    screen.querySelector('[data-action="place"]').disabled = !address;
    return;
  } else return;
  document.getElementById("products").innerHTML = productGrid();
});
run(() => openView("catalog"));
