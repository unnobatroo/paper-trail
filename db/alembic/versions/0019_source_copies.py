"""where the Wayback Machine keeps a copy of each confirmed source"""

from pathlib import Path

from alembic import op

revision = "0019_source_copies"
down_revision = "0018_link_decided_at"
branch_labels = None
depends_on = None


def upgrade():
    path = Path(__file__).resolve().parents[2] / "sql/026_source_copies.sql"
    op.get_bind().exec_driver_sql(path.read_text())


def downgrade():
    raise RuntimeError("restore a verified backup instead")
