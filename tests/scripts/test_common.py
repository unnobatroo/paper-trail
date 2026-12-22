from common import read_jsonl


def test_a_line_separator_inside_a_text_does_not_break_the_row(tmp_path):
    file = tmp_path / "rows.jsonl"
    file.write_text('{"text": "első\u2028második"}\n\n{"text": "b"}\n', encoding="utf-8")
    assert read_jsonl(file) == [{"text": "első\u2028második"}, {"text": "b"}]
