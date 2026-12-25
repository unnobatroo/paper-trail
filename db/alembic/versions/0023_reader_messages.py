"""readers can send a source, or say what is wrong"""

from pathlib import Path

from alembic import op

revision = "0023_reader_messages"
down_revision = "0022_promise_done"
branch_labels = None
depends_on = None


def upgrade():
    path = Path(__file__).resolve().parents[2] / "sql/030_reader_messages.sql"
    op.get_bind().exec_driver_sql(path.read_text())


def downgrade():
    raise RuntimeError("restore a verified backup instead")
