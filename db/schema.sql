PRAGMA foreign_keys = ON;

CREATE TABLE users (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('buyer', 'picker', 'courier'))
);
CREATE TABLE addresses (
    id INTEGER PRIMARY KEY,
    buyer_id INTEGER NOT NULL REFERENCES users,
    label TEXT NOT NULL
);
CREATE TABLE categories (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE
);
CREATE TABLE products (
    id INTEGER PRIMARY KEY,
    category_id INTEGER NOT NULL REFERENCES categories,
    name TEXT NOT NULL UNIQUE,
    pack TEXT NOT NULL,
    price_kzt INTEGER NOT NULL CHECK (price_kzt > 0),
    photo TEXT NOT NULL
);
CREATE TABLE inventory (
    product_id INTEGER PRIMARY KEY REFERENCES products,
    available INTEGER NOT NULL CHECK (available >= 0)
);
CREATE TABLE orders (
    id INTEGER PRIMARY KEY,
    address_id INTEGER NOT NULL REFERENCES addresses,
    picker_id INTEGER NOT NULL REFERENCES users,
    courier_id INTEGER NOT NULL REFERENCES users,
    status TEXT NOT NULL CHECK (status IN ('picking','waiting','ready','en_route','delivered','cancelled')),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE order_lines (
    id INTEGER PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES orders,
    original_id INTEGER NOT NULL REFERENCES products,
    original_price_kzt INTEGER NOT NULL CHECK (original_price_kzt > 0),
    quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 20),
    status TEXT NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved','missing','replaced','removed')),
    UNIQUE (order_id, original_id)
);
CREATE TABLE replacement_offers (
    id INTEGER PRIMARY KEY,
    line_id INTEGER NOT NULL REFERENCES order_lines,
    substitute_id INTEGER REFERENCES products,
    price_kzt INTEGER,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','rejected')),
    CHECK ((substitute_id IS NULL AND price_kzt IS NULL AND status <> 'accepted')
        OR (substitute_id IS NOT NULL AND price_kzt IS NOT NULL AND price_kzt > 0))
);
CREATE UNIQUE INDEX one_pending_offer ON replacement_offers (line_id) WHERE status='pending';
CREATE UNIQUE INDEX one_accepted_offer ON replacement_offers (line_id) WHERE status='accepted';
CREATE TABLE delivery_positions (
    id INTEGER PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES orders,
    step INTEGER NOT NULL CHECK (step BETWEEN 0 AND 3),
    recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    UNIQUE (order_id, step)
);
CREATE TABLE order_events (
    id INTEGER PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES orders,
    actor_id INTEGER NOT NULL REFERENCES users,
    action TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX address_owner_lookup ON addresses (buyer_id, id);
CREATE INDEX order_address_lookup ON orders (address_id, id DESC);
CREATE INDEX order_picker_lookup ON orders (picker_id, status);
CREATE INDEX order_courier_lookup ON orders (courier_id, status);

CREATE VIEW order_totals AS
SELECT o.id AS order_id, COALESCE(SUM(
    CASE l.status WHEN 'replaced' THEN r.price_kzt * l.quantity
                  WHEN 'reserved' THEN l.original_price_kzt * l.quantity
                  ELSE 0 END
), 0) AS subtotal_kzt
FROM orders o
LEFT JOIN order_lines l ON l.order_id=o.id
LEFT JOIN replacement_offers r ON r.line_id=l.id AND r.status='accepted'
GROUP BY o.id;
