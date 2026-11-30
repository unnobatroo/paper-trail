"""an official site's documents, listed before they are read into the corpus"""

from pathlib import Path

from alembic import op

revision = "0014_corpus_items"
down_revision = "0013_commitment_searched_at"
branch_labels = None
depends_on = None


def upgrade():
    path = Path(__file__).resolve().parents[2] / "sql/021_corpus_items.sql"
    op.get_bind().exec_driver_sql(path.read_text())


def downgrade():
    raise RuntimeError("restore a verified backup instead")
