"""Execute and print the numbered example SQLite queries."""

import sys

from store import ROOT, Store


def main():
    if not sys.stdout.isatty():
        sys.stdout.reconfigure(encoding="utf-8")
    store = Store()
    store.initialize()
    with store.connect() as db:
        for query in (ROOT / "db" / "queries.sql").read_text(encoding="utf-8").split(";"):
            if not query.strip():
                continue
            print(query.strip().splitlines()[0].removeprefix("-- "), flush=True)
            table = db.execute(query)
            print(" | ".join(column[0] for column in table.description))
            for row in table:
                print(" | ".join("—" if cell is None else str(cell) for cell in row))
            print()


if __name__ == "__main__":
    main()
