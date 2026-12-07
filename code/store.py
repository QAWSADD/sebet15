"""SQLite operations for the ordering and substitution workflow."""

import sqlite3
from contextlib import contextmanager
from pathlib import Path

from strategy import ClosestPrice

ROOT = Path(__file__).resolve().parents[1]
DEMO_DATABASE = ROOT / "db" / "sebet15.sqlite"
ROLE_COLUMN = {"buyer": "buyer_id", "picker": "picker_id", "courier": "courier_id"}


class Problem(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def require(condition, status, message):
    if not condition:
        raise Problem(status, message)


def checked_int(value, low, high, message):
    require(type(value) is int and low <= value <= high, 400, message)
    return value


class Store:
    def __init__(self, database=DEMO_DATABASE, strategy=None):
        self.database = Path(database)
        self.strategy = strategy or ClosestPrice()

    @contextmanager
    def connect(self, write=False):
        connection = sqlite3.connect(self.database, timeout=4)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys=ON")
        try:
            with connection:
                if write:
                    connection.execute("BEGIN IMMEDIATE")
                yield connection
        finally:
            connection.close()

    def initialize(self):
        self.database.parent.mkdir(parents=True, exist_ok=True)
        with self.connect() as db:
            if db.execute("SELECT 1 FROM sqlite_master WHERE name='orders'").fetchone():
                return
            sql = [(ROOT / "db" / name).read_text(encoding="utf-8") for name in ("schema.sql", "seed.sql")]
            db.executescript("BEGIN IMMEDIATE;\n" + "\n".join(sql) + "\nCOMMIT;")

    def catalog(self):
        with self.connect() as db:
            return [dict(row) for row in db.execute("""
                SELECT p.*, c.name AS category, i.available FROM products p
                JOIN categories c ON c.id=p.category_id
                JOIN inventory i ON i.product_id=p.id ORDER BY p.id
            """)]

    def actor(self, db, actor_id, role=None):
        user = db.execute("SELECT * FROM users WHERE id=?", (actor_id,)).fetchone()
        require(user and (role is None or user["role"] == role), 403, "Действие недоступно для этой роли.")
        return user

    def addresses(self, actor_id):
        with self.connect() as db:
            self.actor(db, actor_id, "buyer")
            return [dict(row) for row in db.execute("SELECT id, label FROM addresses WHERE buyer_id=?", (actor_id,))]

    def orders_for(self, actor_id):
        with self.connect() as db:
            user = self.actor(db, actor_id)
            column = ROLE_COLUMN[user["role"]]
            rows = db.execute(f"""
                SELECT o.id, o.status, o.created_at, t.subtotal_kzt
                FROM orders o JOIN order_totals t ON t.order_id=o.id
                JOIN addresses a ON a.id=o.address_id
                WHERE {column}=? ORDER BY o.id DESC LIMIT 30
            """, (actor_id,)).fetchall()
            return [dict(row) for row in rows]

    def owned(self, db, actor_id, order_id, role=None):
        user = self.actor(db, actor_id, role)
        row = db.execute("""
            SELECT o.*, a.buyer_id FROM orders o JOIN addresses a ON a.id=o.address_id WHERE o.id=?
        """, (order_id,)).fetchone()
        require(row and row[ROLE_COLUMN[user["role"]]] == actor_id, 404, "Заказ не найден.")
        return row

    def details(self, actor_id, order_id):
        with self.connect() as db:
            order = self.owned(db, actor_id, order_id)
            lines = [dict(row) for row in db.execute("""
                SELECT l.*, p.name, p.pack, p.photo
                FROM order_lines l JOIN products p ON p.id=l.original_id
                WHERE l.order_id=? ORDER BY l.id
            """, (order_id,))]
            offers = [dict(row) for row in db.execute("""
                SELECT r.*, p.name, p.pack, p.photo FROM replacement_offers r
                JOIN order_lines l ON l.id=r.line_id
                LEFT JOIN products p ON p.id=r.substitute_id
                WHERE l.order_id=? ORDER BY r.id DESC
            """, (order_id,))]
            address = db.execute("SELECT label FROM addresses WHERE id=?", (order["address_id"],)).fetchone()
            subtotal = db.execute("SELECT subtotal_kzt FROM order_totals WHERE order_id=?", (order_id,)).fetchone()
            step = db.execute("SELECT MAX(step) AS step FROM delivery_positions WHERE order_id=?", (order_id,)).fetchone()
            return {"id": order_id, "status": order["status"], "address": address["label"],
                    "subtotal_kzt": subtotal["subtotal_kzt"], "lines": lines, "offers": offers, "step": step["step"]}

    def reserve(self, db, product_id, quantity, message):
        update = db.execute("""
            UPDATE inventory SET available=available-? WHERE product_id=? AND available>=?
        """, (quantity, product_id, quantity))
        require(update.rowcount == 1, 409, message)

    def event(self, db, order_id, actor_id, action):
        db.execute("INSERT INTO order_events(order_id,actor_id,action) VALUES (?,?,?)", (order_id, actor_id, action))

    def set_status(self, db, order_id, status):
        db.execute("UPDATE orders SET status=? WHERE id=?", (status, order_id))

    def create(self, actor_id, data):
        address = checked_int(data.get("address_id"), 1, 999999999, "Выберите адрес.")
        items = data.get("items")
        require(isinstance(items, list) and 1 <= len(items) <= 10, 400, "Добавьте в корзину от 1 до 10 разных товаров.")
        quantities = {}
        for item in items:
            require(isinstance(item, dict), 400, "Некорректный товар.")
            product = checked_int(item.get("product_id"), 1, 999999999, "Некорректный товар.")
            quantity = checked_int(item.get("quantity"), 1, 20, "Количество должно быть от 1 до 20.")
            require(product not in quantities, 400, "Товар указан дважды.")
            quantities[product] = quantity
        with self.connect(write=True) as db:
            self.actor(db, actor_id, "buyer")
            require(db.execute("SELECT 1 FROM addresses WHERE id=? AND buyer_id=?", (address, actor_id)).fetchone(),
                    403, "Адрес недоступен для этого покупателя.")
            order_id = db.execute("""
                INSERT INTO orders(address_id,picker_id,courier_id,status) VALUES (?,6,8,'picking')
            """, (address,)).lastrowid
            for product, quantity in quantities.items():
                price = db.execute("SELECT price_kzt FROM products WHERE id=?", (product,)).fetchone()
                require(price, 404, "Товар не найден.")
                self.reserve(db, product, quantity, "Остаток изменился. Обновите корзину.")
                db.execute("""
                    INSERT INTO order_lines(order_id,original_id,original_price_kzt,quantity) VALUES (?,?,?,?)
                """, (order_id, product, price["price_kzt"], quantity))
            self.event(db, order_id, actor_id, "created")
        return order_id

    def report_missing(self, actor_id, order_id, line_id):
        with self.connect(write=True) as db:
            order = self.owned(db, actor_id, order_id, "picker")
            require(order["status"] == "picking", 409, "Сначала завершите текущую замену.")
            original = db.execute("""
                SELECT l.*, p.category_id, p.pack, l.original_price_kzt AS price_kzt
                FROM order_lines l JOIN products p ON p.id=l.original_id WHERE l.id=? AND l.order_id=?
            """, (line_id, order_id)).fetchone()
            require(original and original["status"] == "reserved", 409, "Эту позицию уже обработали.")
            db.execute("UPDATE inventory SET available=0 WHERE product_id=?", (original["original_id"],))
            candidates = db.execute("""
                SELECT p.id, p.price_kzt FROM products p JOIN inventory i ON i.product_id=p.id
                WHERE p.id<>? AND p.category_id=? AND p.pack=? AND i.available>=?
            """, (original["original_id"], original["category_id"], original["pack"], original["quantity"]))
            alternative = self.strategy.choose(original, candidates)
            substitute_id, price = (alternative["id"], alternative["price_kzt"]) if alternative else (None, None)
            db.execute("INSERT INTO replacement_offers(line_id,substitute_id,price_kzt) VALUES (?,?,?)",
                       (line_id, substitute_id, price))
            db.execute("UPDATE order_lines SET status='missing' WHERE id=?", (line_id,))
            self.set_status(db, order_id, "waiting")
            self.event(db, order_id, actor_id, "replacement_offered" if alternative else "no_replacement")

    def reply(self, actor_id, order_id, offer_id, accept):
        require(type(accept) is bool, 400, "Выберите принять замену или убрать товар.")
        with self.connect(write=True) as db:
            order = self.owned(db, actor_id, order_id, "buyer")
            offer = db.execute("""
                SELECT r.*, l.quantity FROM replacement_offers r JOIN order_lines l ON l.id=r.line_id
                WHERE r.id=? AND l.order_id=?
            """, (offer_id, order_id)).fetchone()
            require(order["status"] == "waiting" and offer and offer["status"] == "pending",
                    409, "Предложение уже обработано или недоступно.")
            if accept:
                require(offer["substitute_id"] is not None, 409, "Для товара нет доступной замены.")
                self.reserve(db, offer["substitute_id"], offer["quantity"], "Замена закончилась. Можно убрать позицию.")
            db.execute("UPDATE replacement_offers SET status=? WHERE id=?",
                       ("accepted" if accept else "rejected", offer_id))
            db.execute("UPDATE order_lines SET status=? WHERE id=?",
                       ("replaced" if accept else "removed", offer["line_id"]))
            has_items = db.execute("""
                SELECT 1 FROM order_lines WHERE order_id=? AND status IN ('reserved','replaced')
            """, (order_id,)).fetchone()
            self.set_status(db, order_id, "picking" if has_items else "cancelled")
            self.event(db, order_id, actor_id, "replacement_accepted" if accept else "replacement_rejected")

    def finish_picking(self, actor_id, order_id):
        with self.connect(write=True) as db:
            order = self.owned(db, actor_id, order_id, "picker")
            require(order["status"] == "picking", 409, "Заказ ещё ждёт подтверждения покупателя или уже собран.")
            self.set_status(db, order_id, "ready")
            self.event(db, order_id, actor_id, "ready")

    def advance(self, actor_id, order_id):
        with self.connect(write=True) as db:
            order = self.owned(db, actor_id, order_id, "courier")
            require(order["status"] in ("ready", "en_route"), 409, "Заказ ещё не готов или уже доставлен.")
            last = db.execute("SELECT MAX(step) FROM delivery_positions WHERE order_id=?", (order_id,)).fetchone()[0]
            step = 0 if last is None else last + 1
            db.execute("INSERT INTO delivery_positions(order_id,step) VALUES (?,?)", (order_id, step))
            status = "delivered" if step == 3 else "en_route"
            self.set_status(db, order_id, status)
            self.event(db, order_id, actor_id, "position_updated" if step in (1, 2) else status)
