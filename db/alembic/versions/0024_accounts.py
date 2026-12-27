"""reviewers log in with a name and a password"""

from pathlib import Path

from alembic import op

revision = "0024_accounts"
down_revision = "0023_reader_messages"
branch_labels = None
depends_on = None


def upgrade():
    path = Path(__file__).resolve().parents[2] / "sql/031_accounts.sql"
    op.get_bind().exec_driver_sql(path.read_text())


def downgrade():
    raise RuntimeError("restore a verified backup instead")
