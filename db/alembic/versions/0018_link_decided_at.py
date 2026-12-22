"""record when a match was confirmed or rejected"""

from pathlib import Path

from alembic import op

revision = "0018_link_decided_at"
down_revision = "0017_corpus_items_page_index"
branch_labels = None
depends_on = None


def upgrade():
    path = Path(__file__).resolve().parents[2] / "sql/025_link_decided_at.sql"
    op.get_bind().exec_driver_sql(path.read_text())


def downgrade():
    raise RuntimeError("restore a verified backup instead")
