ALTER TABLE orders ADD COLUMN payment_provider TEXT NOT NULL DEFAULT 'infinitepay';
ALTER TABLE orders ADD COLUMN payment_status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE orders ADD COLUMN total_cents INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN paid_amount_cents INTEGER;
ALTER TABLE orders ADD COLUMN installments INTEGER;
ALTER TABLE orders ADD COLUMN capture_method TEXT;
ALTER TABLE orders ADD COLUMN infinitepay_order_nsu TEXT;
ALTER TABLE orders ADD COLUMN infinitepay_slug TEXT;
ALTER TABLE orders ADD COLUMN infinitepay_transaction_nsu TEXT;
ALTER TABLE orders ADD COLUMN checkout_url TEXT;
ALTER TABLE orders ADD COLUMN receipt_url TEXT;
ALTER TABLE orders ADD COLUMN paid_at TEXT;

CREATE INDEX IF NOT EXISTS idx_orders_infinitepay_nsu ON orders (infinitepay_order_nsu);
CREATE INDEX IF NOT EXISTS idx_orders_payment_status ON orders (payment_status);
