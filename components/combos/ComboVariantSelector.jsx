'use client';

import React from 'react';
import { Check, AlertTriangle, Package } from 'lucide-react';
import { getProductVariantStock } from '@/utils/stockHelper';
import { getProductSelectionCapabilities, resolveProductVariant } from '@/utils/comboHelper';

/**
 * Renders independent variant selection cards for every fixed product inside a combo.
 * Selecting size/colour for one product never affects another product.
 */
export default function ComboVariantSelector({
  combo,
  comboQuantity = 1,
  selections = [],
  onChangeSelection,
}) {
  const items = combo?.items || [];

  const getItemSelection = (productId) =>
    selections.find((s) => String(s.productId) === String(productId)) || {
      productId: String(productId),
      selectedSize: '',
      selectedColor: '',
    };

  return (
    <div className="combo-variants-stack">
      {items.map((comboItem, idx) => {
        const product = comboItem.productId;
        if (!product) return null;

        const pid = String(product._id);
        const sel = getItemSelection(pid);
        const caps = getProductSelectionCapabilities(product, comboItem);
        const qtyPerCombo = comboItem.quantity || 1;
        const requiredUnits = comboQuantity * qtyPerCombo;

        const resolution = resolveProductVariant(
          product,
          sel.selectedSize,
          sel.selectedColor,
          comboItem
        );

        // Determine display image based on selected color
        const matchedColorObj = caps.colors.find(
          (c) => c.name.trim().toLowerCase() === String(sel.selectedColor || '').trim().toLowerCase()
        );
        const displayImg =
          matchedColorObj?.images?.[0] ||
          matchedColorObj?.image ||
          product.images?.[0] ||
          '/logo2.png';

        const selectionComplete =
          (!caps.requiresSize || Boolean(sel.selectedSize)) &&
          (!caps.requiresColor || Boolean(sel.selectedColor));

        const hasEnoughStock = resolution.valid && resolution.availableStock >= requiredUnits;

        return (
          <div key={pid} className="combo-item-selector-card glass-panel">
            <div className="item-header-row">
              <span className="product-step-badge">Product {idx + 1}</span>
              <span className="fixed-qty-badge">
                <Package size={12} /> {qtyPerCombo} {qtyPerCombo === 1 ? 'unit' : 'units'} per combo
              </span>
            </div>

            <div className="item-main-body">
              <img src={displayImg} alt={product.name} className="item-thumb" />

              <div className="item-details-col">
                <h3 className="item-title">{product.name}</h3>
                <div className="item-price-meta">
                  <span>Regular Price: ₹{product.price}</span>
                  {product.sku && <span className="sku-tag">SKU: {product.sku}</span>}
                </div>

                {/* COLOUR SELECTOR (Independent for this product) */}
                {caps.requiresColor && (
                  <div className="variant-block">
                    <div className="var-label-row">
                      <span>Colour:</span>
                      <strong>{sel.selectedColor || 'Select a colour'}</strong>
                    </div>
                    <div className="color-options-row">
                      {caps.colors.map((colorObj) => {
                        const isSelected =
                          String(sel.selectedColor || '').toLowerCase() ===
                          colorObj.name.trim().toLowerCase();

                        // Check if this color has stock for the currently selected size (or ANY size if no size chosen yet)
                        let colorAvailable = true;
                        if (caps.requiresSize) {
                          if (sel.selectedSize) {
                            colorAvailable =
                              getProductVariantStock(product, sel.selectedSize, colorObj.name) >= requiredUnits;
                          } else {
                            colorAvailable = caps.sizes.some(
                              (sz) => getProductVariantStock(product, sz, colorObj.name) >= requiredUnits
                            );
                          }
                        } else {
                          colorAvailable =
                            getProductVariantStock(product, '', colorObj.name) >= requiredUnits;
                        }

                        return (
                          <button
                            key={colorObj.name}
                            type="button"
                            disabled={!colorAvailable}
                            onClick={() =>
                              onChangeSelection(pid, {
                                ...sel,
                                productId: pid,
                                selectedColor: colorObj.name,
                              })
                            }
                            className={`color-pill ${isSelected ? 'selected' : ''} ${
                              !colorAvailable ? 'unavailable' : ''
                            }`}
                            title={
                              colorAvailable
                                ? colorObj.name
                                : `${colorObj.name} (Unavailable / Out of Stock)`
                            }
                          >
                            <span
                              className="swatch-dot"
                              style={{ backgroundColor: colorObj.hex || '#222' }}
                            />
                            <span>{colorObj.name}</span>
                            {isSelected && <Check size={12} />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* SIZE SELECTOR (Independent for this product) */}
                {caps.requiresSize && (
                  <div className="variant-block">
                    <div className="var-label-row">
                      <span>Size:</span>
                      <strong>{sel.selectedSize || 'Select a size'}</strong>
                    </div>
                    <div className="size-options-row">
                      {caps.sizes.map((sz) => {
                        const isSelected =
                          String(sel.selectedSize || '').toUpperCase() === sz.toUpperCase();

                        let sizeStockCount = 0;
                        if (caps.requiresColor) {
                          if (sel.selectedColor) {
                            sizeStockCount = getProductVariantStock(product, sz, sel.selectedColor);
                          } else {
                            // Max available across any color if color not picked yet
                            sizeStockCount = Math.max(
                              ...caps.colors.map((c) => getProductVariantStock(product, sz, c.name))
                            );
                          }
                        } else {
                          sizeStockCount = getProductVariantStock(product, sz, '');
                        }

                        const sizeAvailable = sizeStockCount >= requiredUnits;

                        return (
                          <button
                            key={sz}
                            type="button"
                            disabled={!sizeAvailable}
                            onClick={() =>
                              onChangeSelection(pid, {
                                ...sel,
                                productId: pid,
                                selectedSize: sz,
                              })
                            }
                            className={`size-pill ${isSelected ? 'selected' : ''} ${
                              !sizeAvailable ? 'unavailable' : ''
                            }`}
                            title={
                              sizeAvailable
                                ? `Size ${sz} (${sizeStockCount} in stock)`
                                : `Size ${sz} unavailable for selected combination`
                            }
                          >
                            {sz}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* NON-SELECTABLE INFO (when product has no sizes/colors) */}
                {!caps.requiresSize && !caps.requiresColor && (
                  <div className="fixed-variant-note">
                    Standard Edition (No size/colour configuration required)
                  </div>
                )}

                {/* AVAILABILITY INDICATOR */}
                <div className="availability-row">
                  {!selectionComplete ? (
                    <span className="avail-pending">
                      Please select{' '}
                      {[
                        caps.requiresColor && !sel.selectedColor ? 'colour' : null,
                        caps.requiresSize && !sel.selectedSize ? 'size' : null,
                      ]
                        .filter(Boolean)
                        .join(' & ')}
                    </span>
                  ) : hasEnoughStock ? (
                    <span className="avail-ok">
                      <Check size={14} /> In Stock ({resolution.availableStock} available
                      {requiredUnits > 1 ? ` — needs ${requiredUnits}` : ''})
                    </span>
                  ) : (
                    <span className="avail-out">
                      <AlertTriangle size={14} /> {resolution.error || `Only ${resolution.availableStock} available (needs ${requiredUnits})`}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })}

      <style jsx>{`
        .combo-variants-stack {
          display: flex;
          flex-direction: column;
          gap: 1rem;
        }
        .combo-item-selector-card {
          padding: 1.15rem;
          border-radius: 16px;
          border: 1px solid var(--border-color);
        }
        .item-header-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 0.85rem;
          gap: 0.5rem;
        }
        .product-step-badge {
          font-size: 0.72rem;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          padding: 3px 9px;
          border-radius: 99px;
          background: var(--accent-light);
          color: var(--accent-primary);
        }
        .fixed-qty-badge {
          font-size: 0.72rem;
          font-weight: 700;
          color: var(--text-muted);
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }
        .item-main-body {
          display: flex;
          gap: 1rem;
          align-items: flex-start;
        }
        .item-thumb {
          width: 90px;
          height: 112px;
          object-fit: cover;
          border-radius: 12px;
          border: 1px solid var(--border-color);
          flex-shrink: 0;
        }
        .item-details-col {
          flex: 1;
          min-width: 0;
        }
        .item-title {
          margin: 0;
          font-size: 1.05rem;
          font-weight: 800;
        }
        .item-price-meta {
          display: flex;
          gap: 0.75rem;
          font-size: 0.78rem;
          color: var(--text-muted);
          margin: 0.2rem 0 0.75rem;
          flex-wrap: wrap;
        }
        .sku-tag {
          font-family: monospace;
        }
        .variant-block {
          margin-bottom: 0.75rem;
        }
        .var-label-row {
          display: flex;
          gap: 0.4rem;
          font-size: 0.78rem;
          margin-bottom: 0.4rem;
          color: var(--text-muted);
        }
        .var-label-row strong {
          color: var(--text-primary);
        }
        .color-options-row,
        .size-options-row {
          display: flex;
          flex-wrap: wrap;
          gap: 0.45rem;
        }
        .color-pill {
          display: inline-flex;
          align-items: center;
          gap: 0.4rem;
          padding: 0.35rem 0.65rem;
          border-radius: 8px;
          border: 1.5px solid var(--border-color);
          background: var(--bg-tertiary);
          color: var(--text-primary);
          font-size: 0.78rem;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .color-pill.selected {
          border-color: var(--accent-primary);
          background: var(--accent-light);
        }
        .color-pill.unavailable {
          opacity: 0.38;
          cursor: not-allowed;
          text-decoration: line-through;
        }
        .swatch-dot {
          width: 13px;
          height: 13px;
          border-radius: 50%;
          border: 1px solid rgba(255, 255, 255, 0.35);
          flex-shrink: 0;
        }
        .size-pill {
          min-width: 42px;
          height: 36px;
          padding: 0 0.6rem;
          border-radius: 8px;
          border: 1.5px solid var(--border-color);
          background: var(--bg-tertiary);
          color: var(--text-primary);
          font-size: 0.8rem;
          font-weight: 800;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .size-pill.selected {
          border-color: var(--accent-primary);
          background: var(--accent-primary);
          color: #ffffff;
        }
        .size-pill.unavailable {
          opacity: 0.35;
          cursor: not-allowed;
          text-decoration: line-through;
        }
        .fixed-variant-note {
          font-size: 0.78rem;
          color: var(--text-muted);
          margin-bottom: 0.5rem;
        }
        .availability-row {
          margin-top: 0.5rem;
          font-size: 0.78rem;
          font-weight: 700;
        }
        .avail-pending {
          color: #f59e0b;
        }
        .avail-ok {
          color: #10b981;
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }
        .avail-out {
          color: #ef4444;
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }
        @media (max-width: 560px) {
          .item-main-body {
            flex-direction: column;
          }
          .item-thumb {
            width: 100%;
            height: 190px;
          }
        }
      `}</style>
    </div>
  );
}

