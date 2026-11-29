"""note when the evidence search last ran for a commitment, so nothing found isn't never searched"""

from pathlib import Path

from alembic import op

revision = "0013_commitment_searched_at"
down_revision = "0012_ingest_page_misses"
branch_labels = None
depends_on = None


def upgrade():
    path = Path(__file__).resolve().parents[2] / "sql/020_commitment_searched_at.sql"
    op.get_bind().exec_driver_sql(path.read_text())


def downgrade():
    raise RuntimeError("restore a verified backup instead")
