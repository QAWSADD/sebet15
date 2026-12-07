/* Figma Desktop development plugin. Use the generated manifest's existing ID. */
const palette = { bg: "#F8F6EE", paper: "#FFFDF6", ink: "#153D2D", lime: "#D4F17B", line: "#DEDBCF", muted: "#5D665D" };
const frames = [
  { id:"S01", role:"Покупатель", title:"Продукты за 15 минут", sub:"Каталог", rows:[["Зелёные яблоки · 500 г","520 ₸"],["Кефир 2,5% · 500 мл","690 ₸"],["Пшеничный хлеб · 400 г","550 ₸"]], buttons:[["В корзину","S02"]] },
  { id:"S02", role:"Покупатель", title:"Корзина", sub:"Два товара · 1 240 ₸", rows:[["Кефир 2,5%","690 ₸"],["Пшеничный хлеб","550 ₸"]], buttons:[["Оформить заказ","S03"],["Продолжить покупки","S01"]] },
  { id:"S03", role:"Покупатель", title:"Оформление заказа", sub:"Адрес доставки", rows:[["Учебный адрес · дом 15","Выбран"],["Итого по заказу","1 240 ₸"]], buttons:[["Подтвердить заказ","S04"],["Назад в корзину","S02"]] },
  { id:"S04", role:"Сборщик", title:"Очередь сборки", sub:"Заказ №106 · Собираем заказ", rows:[["Кефир 2,5%","Не найден"],["Пшеничный хлеб","В наличии"]], buttons:[["Кефир закончился","S05"],["Заказ собран без замены","S07"]] },
  { id:"S05", role:"Покупатель", title:"Предложена замена", sub:"Разница за позицию +50 ₸", rows:[["Исходный: кефир 2,5% · 500 мл","690 ₸"],["Замена: кефир 1% · 500 мл","740 ₸"]], buttons:[["Принять замену","S06"],["Убрать товар","S10"]] },
  { id:"S06", role:"Сборщик", title:"Замена согласована", sub:"Заказ №106 · Итого 1 290 ₸", rows:[["Кефир 1%","740 ₸"],["Пшеничный хлеб","550 ₸"]], buttons:[["Заказ собран","S07"]] },
  { id:"S07", role:"Курьер", title:"Заказ собран", sub:"Заказ №106 · Учебный адрес · дом 15", rows:[["Точка 1 из 4","Склад"],["Конечная точка","Дом 15"]], buttons:[["Забрать заказ","S08"]] },
  { id:"S08", role:"Курьер", title:"Курьер в пути", sub:"Учебная карта · отмечена точка 3 из 4", rows:[], buttons:[["Отметить доставку","S09"]] },
  { id:"S09", role:"Покупатель", title:"Заказ доставлен", sub:"Заказ №106 · Доставлено", rows:[["Заказ оформлен","Готово"],["Собран и передан курьеру","Готово"],["Доставлен получателю","Готово"]], buttons:[["Вернуться в каталог","S01"]] },
  { id:"S10", role:"Сборщик", title:"Товар убран из заказа", sub:"Заказ №106 · Итого 550 ₸", rows:[["Кефир 2,5%","Убран"],["Пшеничный хлеб","550 ₸"]], buttons:[["Заказ собран","S07"],["Вернуться к замене","S05"]] },
];

function paint(hex) {
  const channel = (start) => parseInt(hex.slice(start, start + 2), 16) / 255;
  return [{ type:"SOLID", color:{r:channel(1),g:channel(3),b:channel(5)} }];
}

function rect(parent, name, x, y, width, height, fill, radius = 12, border) {
  const node = figma.createRectangle();
  parent.appendChild(node);
  node.name = name;
  node.x = x;
  node.y = y;
  node.resize(width, height);
  node.cornerRadius = radius;
  node.fills = paint(fill);
  if (border) node.strokes = paint(border);
  return node;
}

function text(parent, name, chars, x, y, size, bold = false, color = palette.ink) {
  const node = figma.createText();
  parent.appendChild(node);
  node.name = name;
  node.fontName = { family:"Inter", style:bold ? "Bold" : "Regular" };
  node.fontSize = size;
  node.characters = chars;
  node.fills = paint(color);
  node.x = x;
  node.y = y;
  return node;
}

function panel(page, name, x, y, width, height, fill) {
  const frame = figma.createFrame();
  page.appendChild(frame);
  frame.name = name;
  frame.x = x;
  frame.y = y;
  frame.resize(width, height);
  frame.fills = paint(fill);
  return frame;
}

async function build() {
  await Promise.all(["Regular","Bold"].map(style => figma.loadFontAsync({ family:"Inter", style })));
  const page = figma.createPage();
  page.name = "Себет 15 • прототип";
  await figma.setCurrentPageAsync(page);
  const system = panel(page, "Дизайн-система", -450, 0, 405, 590, palette.paper);
  text(system, "Заголовок", "Дизайн-система", 24, 24, 28, true);
  Object.entries(palette).forEach(([label, value], i) => {
    rect(system, label, 24, 85 + i*40, 32, 28, value, 5, palette.line);
    text(system, label, label + " " + value, 70, 90 + i*40, 15);
  });
  text(system, "Шрифт", "Inter Regular / Inter Bold", 24, 340, 17);
  const button = figma.createComponent();
  system.appendChild(button);
  button.name = "Кнопка / Основная";
  button.resize(240, 50);
  button.x = 24; button.y = 382; button.cornerRadius = 10;
  button.fills = paint(palette.lime);
  text(button, "Название", "Действие", 16, 14, 17, true);
  rect(system, "Поле выбора", 24, 450, 240, 50, palette.paper, 10, palette.line);
  text(system, "Название поля", "Выберите значение", 41, 465, 16);
  rect(system, "Карточка", 24, 515, 240, 53, palette.paper, 14, palette.line);
  text(system, "Товар", "Наименование · цена", 41, 532, 16, true);
  const links = [];
  const destinations = new Map();
  for (const [index, model] of frames.entries()) {
    const frame = panel(page, model.id + " " + model.title, (index % 3)*1050, Math.floor(index/3)*650, 1000, 588, palette.bg);
    destinations.set(model.id, frame.id);
    text(frame, "Бренд", "Себет 15", 32, 22, 30, true);
    text(frame, "Роль", "Роль: " + model.role, 770, 30, 18);
    rect(frame, "Разделитель", 32, 73, 936, 1, palette.line, 0);
    const catalog = model.id === "S01";
    if (catalog) rect(frame, "Витрина", 32, 100, 936, 113, palette.ink);
    text(frame, "Заголовок", model.title, catalog ? 52 : 32, 115, 42, true, catalog ? palette.paper : palette.ink);
    text(frame, "Подзаголовок", model.sub, 32, catalog ? 224 : 182, 20);
    if (model.id === "S08") {
      rect(frame, "Учебная карта", 34, 235, 900, 205, "#E9E5D8");
      [74, 112, 154, 194].forEach(offset => rect(frame, "Улица", 45, 235 + offset, 875, 4, palette.paper, 0));
      const stops=[[132,375],[339,337],[564,297],[782,264]];
      for (let i=1;i<stops.length;i++) {
        const [x,y]=stops[i-1], [nx,ny]=stops[i];
        const segment=rect(frame,"Маршрут",x,y,Math.hypot(nx-x,ny-y),4,palette.ink,1);
        segment.rotation=-Math.atan2(ny-y,nx-x)*180/Math.PI;
      }
      stops.forEach(([x,y], i)=>rect(frame, "Точка " + (i+1), x-9, y-9, 18,18, i===2 ? palette.ink : palette.lime, 9, palette.ink));
    }
    for (const [i,[label,price]] of model.rows.entries()) {
      const y = (catalog ? 265 : 235) + i*66;
      rect(frame, "Карточка " + label, 32, y, 936, 57, palette.paper, 13, palette.line);
      text(frame, "Название", label, 52, y+16, 18, true);
      text(frame, "Подпись", price, 800, y+16, 17);
    }
    model.buttons.forEach(([label, target], i) => {
      const click = button.createInstance();
      frame.appendChild(click);
      click.x = 32 + i*310; click.y = 501; click.resize(290, 50);
      if (i) { click.fills=paint(palette.paper); click.strokes=paint(palette.line); }
      click.findOne(node => node.type === "TEXT" && node.name === "Название").characters = label;
      click.name = label;
      links.push([click, target]);
    });
  }
  for (const [node, target] of links) {
    await node.setReactionsAsync([{trigger:{type:"ON_CLICK"}, actions:[
      {type:"NODE",destinationId:destinations.get(target), navigation:"NAVIGATE", transition:null, preserveScrollPosition:false},
    ]}]);
  }
  page.flowStartingPoints = [{nodeId:destinations.get("S01"),name:"От каталога до доставки"}];
  figma.viewport.scrollAndZoomIntoView([await figma.getNodeByIdAsync(destinations.get("S01"))]);
  figma.closePlugin("Себет 15 — 10 экранов и " + links.length + " переходов.");
}

build().catch(error => figma.closePlugin(String(error)));
