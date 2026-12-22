"""the public record of what changed, for the history and the feed"""

from pathlib import Path

from alembic import op

revision = "0020_changes"
down_revision = "0018_link_decided_at"
branch_labels = None
depends_on = None


def upgrade():
    path = Path(__file__).resolve().parents[2] / "sql/027_changes.sql"
    op.get_bind().exec_driver_sql(path.read_text())


def downgrade():
    raise RuntimeError("restore a verified backup instead")
