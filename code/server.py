"""Run the Sebet 15 demo on this laptop with Python's standard library."""

import argparse
import json
import re
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from store import DEMO_DATABASE, ROOT, Problem, Store, checked_int, require

PROTOTYPE = ROOT / "prototype"
ORDER_PATH = re.compile(r"/api/orders/([1-9][0-9]{0,8})(?:/(missing|reply|ready|advance))?")


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".webp": "image/webp", ".js": "text/javascript"}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(PROTOTYPE), **kwargs)

    def send_json(self, payload, status=200):
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=UTF-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(raw)

    def actor_id(self):
        normal = self.headers.get("X-Demo-Actor", "")
        require(re.fullmatch(r"[1-9]", normal), 403, "Выберите участника демонстрации.")
        return int(normal)

    def payload(self):
        port = self.server.server_port
        origin = self.headers.get("Origin")
        require(origin in (None, f"http://127.0.0.1:{port}", f"http://localhost:{port}"),
                403, "Форма должна быть открыта на локальном сайте.")
        require(self.headers.get_content_type() == "application/json", 415, "Ожидается JSON.")
        length = self.headers.get("Content-Length", "")
        require(length.isascii() and length.isdecimal() and len(length) <= 4 and 0 < int(length) <= 4096,
                400, "Недопустимый размер запроса.")
        try:
            payload = json.loads(self.rfile.read(int(length)))
        except (UnicodeError, ValueError) as error:
            raise Problem(400, "Некорректный JSON.") from error
        require(isinstance(payload, dict), 400, "Ожидается объект JSON.")
        return payload

    def do_GET(self):
        path = urlsplit(self.path).path
        if not path.startswith("/api/"):
            if path == "/" or path in ("/style.css", "/app.js") or re.fullmatch(r"/assets/[a-z0-9-]+\.webp", path):
                super().do_GET()
            else:
                self.send_error(404)
            return
        try:
            store = self.server.store
            if path == "/api/health":
                value = {"app": "sebet15", "storage": "SQLite"}
            elif path == "/api/catalog":
                value = store.catalog()
            elif path == "/api/addresses":
                value = store.addresses(self.actor_id())
            elif path == "/api/orders":
                value = store.orders_for(self.actor_id())
            elif (match := ORDER_PATH.fullmatch(path)) and not match[2]:
                value = store.details(self.actor_id(), int(match[1]))
            else:
                raise Problem(404, "Страница не найдена.")
            self.send_json(value)
        except Problem as cause:
            self.send_json({"error": str(cause)}, cause.status)

    def do_POST(self):
        try:
            path = urlsplit(self.path).path
            store = self.server.store
            actor = self.actor_id()
            body = self.payload()
            if path == "/api/orders":
                order_id = store.create(actor, body)
                self.send_json(store.details(actor, order_id), 201)
                return
            match = ORDER_PATH.fullmatch(path)
            require(match and match[2], 404, "Страница не найдена.")
            order_id, action = int(match[1]), match[2]
            if action == "missing":
                line_id = checked_int(body.get("line_id"), 1, 999999999, "Выберите позицию.")
                store.report_missing(actor, order_id, line_id)
            elif action == "reply":
                offer_id = checked_int(body.get("offer_id"), 1, 999999999, "Выберите предложение.")
                store.reply(actor, order_id, offer_id, body.get("accept"))
            elif action == "ready":
                store.finish_picking(actor, order_id)
            else:
                store.advance(actor, order_id)
            self.send_json(store.details(actor, order_id))
        except Problem as cause:
            self.send_json({"error": str(cause)}, cause.status)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8174)
    parser.add_argument("--database", type=Path, default=DEMO_DATABASE)
    parser.add_argument("--init-db", action="store_true", help="Initialize SQLite and exit.")
    config = parser.parse_args()
    store = Store(config.database)
    store.initialize()
    if config.init_db:
        return
    with ThreadingHTTPServer(("127.0.0.1", config.port), Handler) as server:
        server.store = store
        print(f"Sebet 15 | http://127.0.0.1:{config.port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
