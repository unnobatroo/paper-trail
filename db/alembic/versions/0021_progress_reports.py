"""mark the municipality's own progress reports among the sources"""

from pathlib import Path

from alembic import op

revision = "0021_progress_reports"
down_revision = "0020_changes"
branch_labels = None
depends_on = None


def upgrade():
    path = Path(__file__).resolve().parents[2] / "sql/028_progress_reports.sql"
    op.get_bind().exec_driver_sql(path.read_text())


def downgrade():
    raise RuntimeError("restore a verified backup instead")
