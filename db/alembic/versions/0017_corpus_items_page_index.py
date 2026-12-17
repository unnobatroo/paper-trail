"""index corpus_items by the page each was read into"""

from pathlib import Path

from alembic import op

revision = "0017_corpus_items_page_index"
down_revision = "0016_commitment_checkable"
branch_labels = None
depends_on = None


def upgrade():
    path = Path(__file__).resolve().parents[2] / "sql/024_corpus_items_page_index.sql"
    op.get_bind().exec_driver_sql(path.read_text())


def downgrade():
    raise RuntimeError("restore a verified backup instead")
