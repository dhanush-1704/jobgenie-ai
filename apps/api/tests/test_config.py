import unittest

from src.core.config import normalize_database_url


class DatabaseUrlTests(unittest.TestCase):
    def test_render_postgres_scheme_uses_psycopg_v3(self):
        self.assertEqual(
            normalize_database_url("postgres://user:pass@host/db"),
            "postgresql+psycopg://user:pass@host/db",
        )

    def test_postgresql_scheme_uses_psycopg_v3(self):
        self.assertEqual(
            normalize_database_url("postgresql://user:pass@host/db"),
            "postgresql+psycopg://user:pass@host/db",
        )

    def test_sqlite_url_is_unchanged(self):
        self.assertEqual(
            normalize_database_url("sqlite:///./jobgenie.db"),
            "sqlite:///./jobgenie.db",
        )


if __name__ == "__main__":
    unittest.main()
