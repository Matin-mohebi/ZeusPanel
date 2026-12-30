"""initial schema

Revision ID: a5c41b27b719
Revises: 
Create Date: 2026-12-29 17:08:52.215338

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'a5c41b27b719'
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('categories', sa.Column('id', sa.Integer(), nullable=False), sa.Column('name', sa.String(length=100), nullable=False), sa.Column('description', sa.String(length=255), nullable=False), sa.PrimaryKeyConstraint('id'))
    op.create_index(op.f('ix_categories_name'), 'categories', ['name'], unique=True)
    op.create_table('system_settings', sa.Column('key', sa.String(length=80), nullable=False), sa.Column('value', sa.Text(), nullable=False), sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False), sa.PrimaryKeyConstraint('key'))
    op.create_table('users', sa.Column('id', sa.Integer(), nullable=False), sa.Column('name', sa.String(length=100), nullable=False), sa.Column('email', sa.String(length=255), nullable=False), sa.Column('hashed_password', sa.String(length=255), nullable=False), sa.Column('role', sa.String(length=20), nullable=False), sa.Column('is_active', sa.Boolean(), nullable=False), sa.Column('language', sa.String(length=5), nullable=False), sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False), sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False), sa.PrimaryKeyConstraint('id'))
    op.create_index(op.f('ix_users_email'), 'users', ['email'], unique=True)
    op.create_index(op.f('ix_users_role'), 'users', ['role'], unique=False)
    op.create_table('activities', sa.Column('id', sa.Integer(), nullable=False), sa.Column('actor_user_id', sa.Integer(), nullable=True), sa.Column('action', sa.String(length=80), nullable=False), sa.Column('entity', sa.String(length=50), nullable=False), sa.Column('entity_id', sa.String(length=40), nullable=False), sa.Column('detail', sa.String(length=300), nullable=False), sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False), sa.ForeignKeyConstraint(['actor_user_id'], ['users.id'], ondelete='SET NULL'), sa.PrimaryKeyConstraint('id'))
    op.create_index(op.f('ix_activities_action'), 'activities', ['action'], unique=False)
    op.create_index(op.f('ix_activities_created_at'), 'activities', ['created_at'], unique=False)
    op.create_table('auth_sessions', sa.Column('id', sa.String(length=36), nullable=False), sa.Column('user_id', sa.Integer(), nullable=False), sa.Column('refresh_token_hash', sa.String(length=64), nullable=False), sa.Column('user_agent', sa.String(length=300), nullable=False), sa.Column('ip_address', sa.String(length=64), nullable=False), sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False), sa.Column('revoked_at', sa.DateTime(timezone=True), nullable=True), sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False), sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'), sa.PrimaryKeyConstraint('id'))
    op.create_index(op.f('ix_auth_sessions_refresh_token_hash'), 'auth_sessions', ['refresh_token_hash'], unique=True)
    op.create_index(op.f('ix_auth_sessions_user_id'), 'auth_sessions', ['user_id'], unique=False)
    op.create_table('notifications', sa.Column('id', sa.Integer(), nullable=False), sa.Column('user_id', sa.Integer(), nullable=False), sa.Column('title', sa.String(length=160), nullable=False), sa.Column('message', sa.String(length=500), nullable=False), sa.Column('type', sa.String(length=30), nullable=False), sa.Column('link', sa.String(length=100), nullable=False), sa.Column('is_read', sa.Boolean(), nullable=False), sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False), sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'), sa.PrimaryKeyConstraint('id'))
    op.create_index(op.f('ix_notifications_user_id'), 'notifications', ['user_id'], unique=False)
    op.create_table('orders', sa.Column('id', sa.Integer(), nullable=False), sa.Column('order_number', sa.String(length=30), nullable=False), sa.Column('customer_id', sa.Integer(), nullable=False), sa.Column('status', sa.String(length=20), nullable=False), sa.Column('total', sa.Numeric(precision=12, scale=2), nullable=False), sa.Column('shipping_address', sa.String(length=300), nullable=False), sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False), sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False), sa.ForeignKeyConstraint(['customer_id'], ['users.id']), sa.PrimaryKeyConstraint('id'))
    op.create_index(op.f('ix_orders_customer_id'), 'orders', ['customer_id'], unique=False)
    op.create_index(op.f('ix_orders_order_number'), 'orders', ['order_number'], unique=True)
    op.create_index(op.f('ix_orders_status'), 'orders', ['status'], unique=False)
    op.create_table('password_reset_tokens', sa.Column('id', sa.Integer(), nullable=False), sa.Column('user_id', sa.Integer(), nullable=False), sa.Column('token_hash', sa.String(length=64), nullable=False), sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False), sa.Column('used_at', sa.DateTime(timezone=True), nullable=True), sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'), sa.PrimaryKeyConstraint('id'))
    op.create_index(op.f('ix_password_reset_tokens_token_hash'), 'password_reset_tokens', ['token_hash'], unique=True)
    op.create_table('products', sa.Column('id', sa.Integer(), nullable=False), sa.Column('name', sa.String(length=160), nullable=False), sa.Column('sku', sa.String(length=60), nullable=False), sa.Column('category_id', sa.Integer(), nullable=False), sa.Column('price', sa.Numeric(precision=12, scale=2), nullable=False), sa.Column('stock', sa.Integer(), nullable=False), sa.Column('status', sa.String(length=20), nullable=False), sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False), sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False), sa.ForeignKeyConstraint(['category_id'], ['categories.id']), sa.PrimaryKeyConstraint('id'))
    op.create_index(op.f('ix_products_name'), 'products', ['name'], unique=False)
    op.create_index(op.f('ix_products_sku'), 'products', ['sku'], unique=True)
    op.create_table('order_items', sa.Column('id', sa.Integer(), nullable=False), sa.Column('order_id', sa.Integer(), nullable=False), sa.Column('product_id', sa.Integer(), nullable=False), sa.Column('product_name', sa.String(length=160), nullable=False), sa.Column('unit_price', sa.Numeric(precision=12, scale=2), nullable=False), sa.Column('quantity', sa.Integer(), nullable=False), sa.ForeignKeyConstraint(['order_id'], ['orders.id'], ondelete='CASCADE'), sa.ForeignKeyConstraint(['product_id'], ['products.id']), sa.PrimaryKeyConstraint('id'))
    op.create_index(op.f('ix_order_items_order_id'), 'order_items', ['order_id'], unique=False)


def downgrade() -> None:
    op.drop_table('order_items')
    op.drop_table('products')
    op.drop_table('password_reset_tokens')
    op.drop_table('orders')
    op.drop_table('notifications')
    op.drop_table('auth_sessions')
    op.drop_table('activities')
    op.drop_table('users')
    op.drop_table('system_settings')
    op.drop_table('categories')
