"""let a person mark a promise as done"""

from pathlib import Path

from alembic import op

revision = "0022_promise_done"
down_revision = "0021_progress_reports"
branch_labels = None
depends_on = None


def upgrade():
    path = Path(__file__).resolve().parents[2] / "sql/029_promise_done.sql"
    op.get_bind().exec_driver_sql(path.read_text())


def downgrade():
    raise RuntimeError("restore a verified backup instead")
