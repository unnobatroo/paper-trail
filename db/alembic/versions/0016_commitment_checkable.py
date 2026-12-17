"""whether a commitment can be checked: only those are searched for evidence"""

from pathlib import Path

from alembic import op

revision = "0016_commitment_checkable"
down_revision = "0015_corpus_items"
branch_labels = None
depends_on = None


def upgrade():
    path = Path(__file__).resolve().parents[2] / "sql/023_commitment_checkable.sql"
    op.get_bind().exec_driver_sql(path.read_text())


def downgrade():
    raise RuntimeError("restore a verified backup instead")
