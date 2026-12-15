'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  ShoppingBag,
  Sparkles,
  ShieldCheck,
  Truck,
  Tag,
  Lock,
  CheckCircle2,
} from 'lucide-react';
import ComboVariantSelector from '@/components/combos/ComboVariantSelector';
import { useCart } from '@/contexts/CartContext';
import { getProductSelectionCapabilities, resolveProductVariant } from '@/utils/comboHelper';
import { getOptimizedImageUrl } from '@/utils/imageOptimizer';

export default function ComboDetailPage() {
  const { slug } = useParams();
  const router = useRouter();
  const { addComboToCart } = useCart();

  const [combo, setCombo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [comboQuantity, setComboQuantity] = useState(1);
  const [selections, setSelections] = useState([]);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    async function loadCombo() {
      try {
        setLoading(true);
        setError('');
        const res = await fetch(`/api/combos/${encodeURIComponent(slug)}`);
        const data = await res.json();
        if (data.success && data.combo) {
          setCombo(data.combo);
          // Initialize independent selection slot for every included product (do NOT pre-pick sizes/colours if selection is required, or pre-fill only non-selectable defaults)
          const initialSelections = (data.combo.items || []).map((item) => {
            const prod = item.productId;
            const caps = getProductSelectionCapabilities(prod, item);
            return {
              productId: String(prod?._id || item.productId),
              selectedSize: !caps.requiresSize && caps.hasSizes ? caps.sizes[0] : '',
              selectedColor: !caps.requiresColor && caps.hasColors ? caps.colors[0].name : '',
            };
          });
          setSelections(initialSelections);
        } else {
          setError(data.message || 'Combo offer not found');
        }
      } catch (e) {
        setError('Failed to load combo details');
      } finally {
        setLoading(false);
      }
    }
    if (slug) loadCombo();
  }, [slug]);

  const handleChangeSelection = (productId, nextSelection) => {
    setSelections((prev) =>
      prev.map((s) => (String(s.productId) === String(productId) ? nextSelection : s))
    );
  };

  // Validate ALL included products independently against DB variants and combined quantity stock
  const validationSummary = useMemo(() => {
    if (!combo?.items) return { allReady: false, resolved: [], firstError: '' };

    const resolved = [];
    let firstError = '';

    for (const item of combo.items) {
      const prod = item.productId;
      const pid = String(prod?._id || item.productId);
      const sel = selections.find((s) => String(s.productId) === pid) || {
        selectedSize: '',
        selectedColor: '',
      };

      const check = resolveProductVariant(prod, sel.selectedSize, sel.selectedColor, item);
      const neededUnits = comboQuantity * (item.quantity || 1);

      if (!check.valid) {
        if (!firstError) firstError = check.error;
      } else if (check.availableStock < neededUnits) {
        if (!firstError) {
          firstError = `Only ${check.availableStock} left for "${prod?.name}" (${[check.selectedSize, check.selectedColor].filter(Boolean).join(' / ')})`;
        }
      }

      resolved.push({
        productId: pid,
        selectedSize: check.selectedSize || sel.selectedSize || '',
        selectedColor: check.selectedColor || sel.selectedColor || '',
        valid: check.valid && check.availableStock >= neededUnits,
      });
    }

    return {
      allReady: resolved.length === combo.items.length && resolved.every((r) => r.valid),
      resolved,
      firstError,
    };
  }, [combo, selections, comboQuantity]);

  const handleAddCombo = async () => {
    if (!combo || !validationSummary.allReady) return;
    setAdding(true);
    const result = await addComboToCart(combo._id, validationSummary.resolved, comboQuantity);
    setAdding(false);
    if (result?.success) {
      router.push('/cart');
    }
  };

  if (loading) {
    return (
      <div className="container py-5">
        <div className="skeleton" style={{ height: '520px', borderRadius: '20px' }} />
      </div>
    );
  }

  if (error || !combo) {
    return (
      <div className="container py-5 text-center">
        <div className="glass-panel p-5" style={{ borderRadius: '20px', maxWidth: '520px', margin: '0 auto' }}>
          <h2>Combo Unavailable</h2>
          <p className="text-muted">{error || 'This combo offer does not exist or has expired.'}</p>
          <Link href="/combos" className="btn btn-primary mt-3">
            Explore Other Combos
          </Link>
        </div>
      </div>
    );
  }

  const coverImg = combo.image || combo.items?.[0]?.productId?.images?.[0] || '/logo2.png';
  const savings = Math.max(0, (combo.originalPrice || 0) - (combo.comboPrice || 0));
  const discountPct =
    combo.originalPrice > 0 ? Math.round((savings / combo.originalPrice) * 100) : 0;

  return (
    <div className="container combo-detail-wrapper">
      <Link href="/combos" className="back-link mb-3">
        <ArrowLeft size={16} /> Back to All Combo Offers
      </Link>

      <div className="detail-grid">
        {/* LEFT COLUMN: Cover & Included Gallery */}
        <div className="left-col">
          <div className="cover-card glass-panel">
            <img src={getOptimizedImageUrl(coverImg, 900, 88)} alt={combo.name} className="cover-img" />
            {discountPct > 0 && (
              <span className="hero-save-badge">
                <Tag size={13} /> SAVE {discountPct}% (₹{savings.toFixed(0)} OFF)
              </span>
            )}
          </div>

          <div className="bundle-note glass-panel mt-3">
            <Lock size={16} color="var(--accent-primary)" />
            <div>
              <strong>Fixed Bundle Products</strong>
              <p>
                All {combo.items?.length} items shown are included in this combo. Customise each product&apos;s size and colour independently on the right.
              </p>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Info + Independent Variant Selectors + Add to Cart */}
        <div className="right-col">
          <div className="combo-summary-header glass-panel mb-3">
            <span className="bundle-pill">
              <Sparkles size={13} /> CUSTOMIZABLE COMBO OFFER
            </span>
            <h1 className="combo-title">{combo.name}</h1>
            <p className="combo-desc">{combo.description}</p>

            <div className="pricing-row">
              <span className="final-price">₹{combo.comboPrice?.toFixed(0)}</span>
              {combo.originalPrice > combo.comboPrice && (
                <span className="mrp-price">₹{combo.originalPrice?.toFixed(0)}</span>
              )}
              {savings > 0 && (
                <span className="savings-tag">You Save ₹{savings.toFixed(0)}</span>
              )}
            </div>
          </div>

          <h2 className="section-label mb-2">
            Customize Every Product ({combo.items?.length || 0} Items)
          </h2>

          <ComboVariantSelector
            combo={combo}
            comboQuantity={comboQuantity}
            selections={selections}
            onChangeSelection={handleChangeSelection}
          />

          {/* QUANTITY + ADD TO CART BOX */}
          <div className="cta-panel glass-panel mt-3">
            <div className="qty-row">
              <span className="qty-lbl">Combo Quantity:</span>
              <div className="qty-stepper">
                <button
                  type="button"
                  onClick={() => setComboQuantity((q) => Math.max(1, q - 1))}
                  disabled={comboQuantity <= 1}
                >
                  -
                </button>
                <span>{comboQuantity}</span>
                <button
                  type="button"
                  onClick={() => setComboQuantity((q) => q + 1)}
                >
                  +
                </button>
              </div>
              <div className="total-inline">
                Total: <strong>₹{(combo.comboPrice * comboQuantity).toFixed(0)}</strong>
              </div>
            </div>

            {!validationSummary.allReady && validationSummary.firstError && (
              <div className="validation-hint">{validationSummary.firstError}</div>
            )}

            <button
              type="button"
              disabled={!validationSummary.allReady || adding}
              onClick={handleAddCombo}
              className="btn btn-primary btn-lg w-100 add-combo-btn"
            >
              <ShoppingBag size={18} />
              {adding
                ? 'Adding Combo to Cart...'
                : validationSummary.allReady
                ? `Add Combo to Cart — ₹${(combo.comboPrice * comboQuantity).toFixed(0)}`
                : 'Complete All Product Selections to Add'}
            </button>

            <div className="trust-mini">
              <span><ShieldCheck size={14} color="#10b981" /> Authentic Grizzle Apparel</span>
              <span><Truck size={14} color="#3b82f6" /> Fast Pan-India Delivery</span>
              <span><CheckCircle2 size={14} color="#f59e0b" /> Real-Time Variant Stock</span>
            </div>
          </div>
        </div>
      </div>

      <style jsx>{`
        .combo-detail-wrapper {
          padding-top: 1.5rem;
          padding-bottom: 4rem;
        }
        .back-link {
          display: inline-flex;
          align-items: center;
          gap: 0.45rem;
          font-weight: 700;
          color: var(--text-secondary);
          text-decoration: none;
          font-size: 0.9rem;
          margin-bottom: 1.25rem;
        }
        .detail-grid {
          display: grid;
          grid-template-columns: 420px 1fr;
          gap: 2rem;
          align-items: start;
        }
        .left-col {
          position: sticky;
          top: 90px;
        }
        .cover-card {
          position: relative;
          border-radius: 20px;
          overflow: hidden;
        }
        .cover-img {
          width: 100%;
          aspect-ratio: 4 / 5;
          object-fit: cover;
          display: block;
        }
        .hero-save-badge {
          position: absolute;
          top: 14px;
          left: 14px;
          background: var(--accent-primary);
          color: #fff;
          padding: 0.4rem 0.85rem;
          border-radius: 99px;
          font-size: 0.75rem;
          font-weight: 800;
          display: inline-flex;
          align-items: center;
          gap: 5px;
        }
        .bundle-note {
          display: flex;
          gap: 0.75rem;
          align-items: flex-start;
          padding: 1rem;
          border-radius: 14px;
          margin-top: 1rem;
        }
        .bundle-note strong {
          display: block;
          font-size: 0.86rem;
        }
        .bundle-note p {
          margin: 0.2rem 0 0;
          font-size: 0.78rem;
          color: var(--text-muted);
        }
        .combo-summary-header {
          padding: 1.35rem;
          border-radius: 18px;
          margin-bottom: 1.25rem;
        }
        .bundle-pill {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          font-size: 0.72rem;
          font-weight: 800;
          color: var(--accent-primary);
          background: var(--accent-light);
          padding: 3px 10px;
          border-radius: 99px;
        }
        .combo-title {
          font-size: clamp(1.5rem, 3vw, 2.1rem);
          font-weight: 900;
          margin: 0.5rem 0 0.4rem;
        }
        .combo-desc {
          font-size: 0.9rem;
          color: var(--text-muted);
          margin: 0 0 0.9rem;
        }
        .pricing-row {
          display: flex;
          align-items: center;
          gap: 0.75rem;
          flex-wrap: wrap;
        }
        .final-price {
          font-size: 1.85rem;
          font-weight: 900;
        }
        .mrp-price {
          font-size: 1.05rem;
          color: var(--text-muted);
          text-decoration: line-through;
        }
        .savings-tag {
          background: rgba(16, 185, 129, 0.14);
          color: #10b981;
          border: 1px solid rgba(16, 185, 129, 0.3);
          padding: 0.25rem 0.75rem;
          border-radius: 99px;
          font-size: 0.8rem;
          font-weight: 800;
        }
        .section-label {
          font-size: 1rem;
          font-weight: 800;
          margin: 0 0 0.75rem;
        }
        .cta-panel {
          padding: 1.25rem;
          border-radius: 18px;
          margin-top: 1.25rem;
        }
        .qty-row {
          display: flex;
          align-items: center;
          gap: 1rem;
          margin-bottom: 1rem;
          flex-wrap: wrap;
        }
        .qty-lbl {
          font-size: 0.85rem;
          font-weight: 700;
        }
        .qty-stepper {
          display: inline-flex;
          align-items: center;
          border: 1px solid var(--border-color);
          border-radius: 10px;
          overflow: hidden;
          background: var(--bg-tertiary);
        }
        .qty-stepper button {
          width: 34px;
          height: 34px;
          border: none;
          background: transparent;
          color: var(--text-primary);
          font-weight: 800;
          font-size: 1rem;
          cursor: pointer;
        }
        .qty-stepper span {
          min-width: 34px;
          text-align: center;
          font-weight: 800;
        }
        .total-inline {
          margin-left: auto;
          font-size: 1rem;
        }
        .validation-hint {
          background: rgba(245, 158, 11, 0.12);
          color: #f59e0b;
          border: 1px solid rgba(245, 158, 11, 0.3);
          border-radius: 10px;
          padding: 0.6rem 0.85rem;
          font-size: 0.8rem;
          font-weight: 700;
          margin-bottom: 0.85rem;
        }
        .add-combo-btn:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }
        .trust-mini {
          display: flex;
          justify-content: space-between;
          gap: 0.5rem;
          margin-top: 0.9rem;
          font-size: 0.74rem;
          color: var(--text-muted);
          flex-wrap: wrap;
        }
        .trust-mini span {
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }
        .w-100 { width: 100%; }

        @media (max-width: 960px) {
          .detail-grid {
            grid-template-columns: 1fr;
          }
          .left-col {
            position: static;
          }
        }
      `}</style>
    </div>
  );
}

