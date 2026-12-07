-- Q01. Каталог с ценой и остатками.
SELECT c.name AS category, p.name, p.pack, p.price_kzt, i.available
FROM products p JOIN categories c ON c.id=p.category_id
JOIN inventory i ON i.product_id=p.id
ORDER BY c.id, p.price_kzt;

-- Q02. Очередь выбранного сборщика (в архивных данных ID 7).
SELECT o.id, o.status, a.label, o.created_at
FROM orders o JOIN addresses a ON a.id=o.address_id
WHERE o.picker_id=7 AND o.status IN ('picking','waiting','ready')
ORDER BY o.created_at;

-- Q03. Замены с исходной ценой и разницей за всё количество.
SELECT l.order_id, old.name AS original, alt.name AS alternative,
       (r.price_kzt-l.original_price_kzt)*l.quantity AS difference_kzt, r.status
FROM replacement_offers r JOIN order_lines l ON l.id=r.line_id
JOIN products old ON old.id=l.original_id
LEFT JOIN products alt ON alt.id=r.substitute_id
ORDER BY l.order_id;

-- Q04. Итог заказа на основе снимков цен, без удалённых строк.
SELECT o.id, u.name AS buyer, o.status, t.subtotal_kzt
FROM orders o JOIN addresses a ON a.id=o.address_id JOIN users u ON u.id=a.buyer_id
JOIN order_totals t ON t.order_id=o.id ORDER BY o.id;

-- Q05. Последняя точка каждого переданного курьеру заказа.
SELECT o.id, u.name AS courier, MAX(d.step) AS last_step
FROM orders o JOIN users u ON u.id=o.courier_id
JOIN delivery_positions d ON d.order_id=o.id
GROUP BY o.id, u.name ORDER BY o.id;

-- Q06. Кто и когда изменял состояние заказов.
SELECT e.order_id, u.name AS actor, e.action, e.created_at
FROM order_events e JOIN users u ON u.id=e.actor_id
ORDER BY e.id;
