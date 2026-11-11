"""initial schema: structured metadata tables

Datasets, models, and training runs are the persisted entities with writers
today. remote_jobs, provider_configs, and app_settings are reserved for the
remote-execution phase. Files (dataset data, model.pt, plots) stay on the
filesystem; rows reference them via the path columns.

Revision ID: b28f7ede01c3
Revises:
Create Date: 2026-11-11 14:42:30.329216

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'b28f7ede01c3'
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('app_settings',
    sa.Column('key', sa.String(length=255), nullable=False),
    sa.Column('value', sa.JSON(), nullable=True),
    sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    sa.PrimaryKeyConstraint('key')
    )
    op.create_table('datasets',
    sa.Column('id', sa.String(length=255), nullable=False),
    sa.Column('name', sa.String(length=255), nullable=True),
    sa.Column('data_type', sa.String(length=64), nullable=True),
    sa.Column('task_type', sa.String(length=64), nullable=True),
    sa.Column('num_rows', sa.Integer(), nullable=True),
    sa.Column('columns', sa.JSON(), nullable=True),
    sa.Column('target_column', sa.String(length=255), nullable=True),
    sa.Column('label_map', sa.JSON(), nullable=True),
    sa.Column('source_path', sa.Text(), nullable=True),
    sa.Column('path', sa.Text(), nullable=False),
    sa.Column('size_bytes', sa.Integer(), nullable=True),
    sa.Column('created_at', sa.String(length=64), nullable=True),
    sa.Column('synced_at', sa.DateTime(timezone=True), nullable=False),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_table('models',
    sa.Column('id', sa.String(length=255), nullable=False),
    sa.Column('dataset_id', sa.String(length=255), nullable=True),
    sa.Column('dataset_name', sa.String(length=255), nullable=True),
    sa.Column('task_type', sa.String(length=64), nullable=True),
    sa.Column('model_class', sa.String(length=128), nullable=True),
    sa.Column('num_features', sa.Integer(), nullable=True),
    sa.Column('num_classes', sa.Integer(), nullable=True),
    sa.Column('num_params', sa.Integer(), nullable=True),
    sa.Column('target_column', sa.String(length=255), nullable=True),
    sa.Column('label_map', sa.JSON(), nullable=True),
    sa.Column('init_mode', sa.String(length=32), nullable=True),
    sa.Column('base_model_id', sa.String(length=255), nullable=True),
    sa.Column('freeze_backbone', sa.Boolean(), nullable=True),
    sa.Column('transfer', sa.JSON(), nullable=True),
    sa.Column('epochs', sa.Integer(), nullable=True),
    sa.Column('batch_size', sa.Integer(), nullable=True),
    sa.Column('lr', sa.Float(), nullable=True),
    sa.Column('optimizer', sa.String(length=64), nullable=True),
    sa.Column('optimizer_kwargs', sa.JSON(), nullable=True),
    sa.Column('split', sa.JSON(), nullable=True),
    sa.Column('device', sa.String(length=64), nullable=True),
    sa.Column('history', sa.JSON(), nullable=True),
    sa.Column('test', sa.JSON(), nullable=True),
    sa.Column('size_bytes', sa.Integer(), nullable=True),
    sa.Column('hf_model_id', sa.String(length=255), nullable=True),
    sa.Column('tam_compatible', sa.Boolean(), nullable=True),
    sa.Column('path', sa.Text(), nullable=False),
    sa.Column('created_at', sa.String(length=64), nullable=True),
    sa.Column('synced_at', sa.DateTime(timezone=True), nullable=False),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_table('provider_configs',
    sa.Column('id', sa.String(length=64), nullable=False),
    sa.Column('name', sa.String(length=255), nullable=True),
    sa.Column('enabled', sa.Boolean(), nullable=False),
    sa.Column('settings', sa.JSON(), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_table('remote_jobs',
    sa.Column('id', sa.String(length=64), nullable=False),
    sa.Column('provider', sa.String(length=64), nullable=False),
    sa.Column('external_id', sa.String(length=255), nullable=True),
    sa.Column('model_id', sa.String(length=255), nullable=True),
    sa.Column('status', sa.String(length=32), nullable=False),
    sa.Column('config', sa.JSON(), nullable=True),
    sa.Column('result', sa.JSON(), nullable=True),
    sa.Column('error', sa.Text(), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_table('training_runs',
    sa.Column('id', sa.String(length=32), nullable=False),
    sa.Column('model_id', sa.String(length=255), nullable=True),
    sa.Column('dataset_id', sa.String(length=255), nullable=True),
    sa.Column('status', sa.String(length=32), nullable=False),
    sa.Column('task', sa.String(length=64), nullable=True),
    sa.Column('epochs', sa.Integer(), nullable=True),
    sa.Column('batch_size', sa.Integer(), nullable=True),
    sa.Column('lr', sa.Float(), nullable=True),
    sa.Column('optimizer', sa.String(length=64), nullable=True),
    sa.Column('device', sa.String(length=64), nullable=True),
    sa.Column('init_mode', sa.String(length=32), nullable=True),
    sa.Column('base_model_id', sa.String(length=255), nullable=True),
    sa.Column('config', sa.JSON(), nullable=True),
    sa.Column('result', sa.JSON(), nullable=True),
    sa.Column('logs', sa.Text(), nullable=True),
    sa.Column('error', sa.Text(), nullable=True),
    sa.Column('duration_seconds', sa.Float(), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('finished_at', sa.DateTime(timezone=True), nullable=True),
    sa.ForeignKeyConstraint(['dataset_id'], ['datasets.id'], ondelete='SET NULL'),
    sa.ForeignKeyConstraint(['model_id'], ['models.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id')
    )


def downgrade() -> None:
    op.drop_table('training_runs')
    op.drop_table('remote_jobs')
    op.drop_table('provider_configs')
    op.drop_table('models')
    op.drop_table('datasets')
    op.drop_table('app_settings')
    # ### end Alembic commands ###
