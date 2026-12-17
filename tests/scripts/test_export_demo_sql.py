"""the demo export moves pg_dump's statements into the demo schema and nothing else"""

import importlib.util
from pathlib import Path

_SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "ops" / "export_demo_sql.py"
_spec = importlib.util.spec_from_file_location("export_demo_sql", _SCRIPT)
export = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(export)


def test_inserts_and_sequence_resets_point_at_demo_and_stay_statements():
    dump = ("INSERT INTO public.documents OVERRIDING SYSTEM VALUE VALUES\n"
            "\t(1, 'a text that says public.documents stays as written');\n"
            "SELECT pg_catalog.setval('public.documents_id_seq', 1, true);\n")
    assert export.to_demo_data(dump) == (
        "INSERT INTO demo.documents OVERRIDING SYSTEM VALUE VALUES\n"
        "\t(1, 'a text that says public.documents stays as written');\n"
        "SELECT pg_catalog.setval('demo.documents_id_seq', 1, true);\n")
