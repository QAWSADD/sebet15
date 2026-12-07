"""Workflow tests use a fresh temporary SQLite database for every case."""

import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from store import Problem, Store


class SebetTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.store = Store(Path(temporary.name) / "test.sqlite")
        self.store.initialize()

    def create(self, *products):
        return self.store.create(1, {"address_id": 1, "items": [
            {"product_id": p, "quantity": 1} for p in products
        ]})

    def missing(self, *products):
        order_id = self.create(*products)
        before = self.store.details(6, order_id)
        self.store.report_missing(6, order_id, before["lines"][0]["id"])
        return order_id, self.store.details(1, order_id)["offers"][0]

    def test_01_catalog_and_stock(self):
        catalog = self.store.catalog()
        self.assertEqual(len(catalog), 10)
        self.assertIn("available", catalog[0])

    def test_02_create_reserves_stock(self):
        order_id = self.create(3, 5)
        order = self.store.details(1, order_id)
        self.assertEqual((order["status"], order["subtotal_kzt"]), ("picking", 1240))
        self.assertEqual(self.store.catalog()[2]["available"], 9)

    def test_03_empty_cart(self):
        with self.assertRaises(Problem) as result:
            self.create()
        self.assertEqual(result.exception.status, 400)

    def test_04_foreign_address(self):
        with self.assertRaises(Problem) as result:
            self.store.create(1, {"address_id": 2, "items": [{"product_id": 3, "quantity": 1}]})
        self.assertEqual(result.exception.status, 403)

    def test_05_missing_makes_compatible_offer(self):
        order_id, offer = self.missing(3, 5)
        self.assertEqual(self.store.details(1, order_id)["status"], "waiting")
        self.assertEqual((offer["substitute_id"], offer["price_kzt"]), (4, 740))

    def test_06_accept_reprices_and_reserves(self):
        order_id, offer = self.missing(3, 5)
        self.store.reply(1, order_id, offer["id"], True)
        order = self.store.details(1, order_id)
        self.assertEqual((order["status"], order["subtotal_kzt"]), ("picking", 1290))
        self.assertEqual(self.store.catalog()[3]["available"], 8)

    def test_07_reject_drops_only_missing_line(self):
        order_id, offer = self.missing(3, 5)
        self.store.reply(1, order_id, offer["id"], False)
        self.assertEqual(self.store.details(1, order_id)["subtotal_kzt"], 550)
        self.assertEqual(self.store.catalog()[3]["available"], 9)

    def test_08_no_candidate_and_cancel_last_item(self):
        with self.store.connect(write=True) as db:
            db.execute("UPDATE inventory SET available=0 WHERE product_id=4")
        order_id, offer = self.missing(3)
        self.assertIsNone(offer["substitute_id"])
        with self.assertRaises(Problem):
            self.store.reply(1, order_id, offer["id"], True)
        self.store.reply(1, order_id, offer["id"], False)
        self.assertEqual(self.store.details(1, order_id)["status"], "cancelled")

    def test_09_concurrent_accept_only_once(self):
        order_id, offer = self.missing(3, 5)
        def accept():
            try:
                self.store.reply(1, order_id, offer["id"], True)
                return "ok"
            except Problem as cause:
                return cause.status
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(lambda _: accept(), range(2)))
        self.assertCountEqual(results, ["ok", 409])
        self.assertEqual(self.store.catalog()[3]["available"], 8)

    def test_10_wrong_role_and_other_customer(self):
        order_id = self.create(3)
        with self.assertRaises(Problem) as reading:
            self.store.details(2, order_id)
        with self.assertRaises(Problem) as writing:
            self.store.finish_picking(1, order_id)
        self.assertEqual((reading.exception.status, writing.exception.status), (404, 403))

    def test_11_waiting_blocks_picker_and_courier(self):
        order_id, _ = self.missing(3, 5)
        with self.assertRaises(Problem):
            self.store.finish_picking(6, order_id)
        with self.assertRaises(Problem):
            self.store.advance(8, order_id)

    def test_12_four_courier_positions(self):
        order_id = self.create(5)
        self.store.finish_picking(6, order_id)
        for step in range(4):
            self.store.advance(8, order_id)
            self.assertEqual(self.store.details(1, order_id)["step"], step)
        self.assertEqual(self.store.details(1, order_id)["status"], "delivered")

    def test_13_substitute_stock_race_rolls_back(self):
        order_id, offer = self.missing(3, 5)
        with self.store.connect(write=True) as db:
            db.execute("UPDATE inventory SET available=0 WHERE product_id=4")
        with self.assertRaises(Problem) as result:
            self.store.reply(1, order_id, offer["id"], True)
        self.assertEqual(result.exception.status, 409)
        order = self.store.details(1, order_id)
        self.assertEqual((order["status"], order["offers"][0]["status"]), ("waiting", "pending"))

    def test_14_initial_reservation_rollback(self):
        with self.store.connect(write=True) as db:
            db.execute("UPDATE inventory SET available=0 WHERE product_id=5")
        with self.assertRaises(Problem):
            self.create(3, 5)
        self.assertEqual(self.store.catalog()[2]["available"], 10)
        self.assertEqual(self.store.orders_for(1), [])

    def test_15_order_log(self):
        order_id = self.create(5)
        self.store.finish_picking(6, order_id)
        with self.store.connect() as db:
            events = db.execute("SELECT action FROM order_events WHERE order_id=? ORDER BY id", (order_id,))
            self.assertEqual([row[0] for row in events], ["created", "ready"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
