'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Search,
  Plus,
  Trash2,
  Upload,
  Eye,
  Save,
  CheckCircle2,
  Package,
  Sliders,
  DollarSign,
  Info,
  X,
  AlertCircle,
} from 'lucide-react';
import { useToast } from '@/components/ui/Toast';

function formatDateInput(dt) {
  if (!dt) return '';
  const d = new Date(dt);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().split('T')[0];
}

export default function ComboForm({ initialCombo = null, isEdit = false }) {
  const router = useRouter();
  const { addToast } = useToast();

  const [allProducts, setAllProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productSearch, setProductSearch] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const [name, setName] = useState(initialCombo?.name || '');
  const [description, setDescription] = useState(initialCombo?.description || '');
  const [image, setImage] = useState(initialCombo?.image || '');
  const [startDate, setStartDate] = useState(formatDateInput(initialCombo?.startDate));
  const [endDate, setEndDate] = useState(formatDateInput(initialCombo?.endDate));
  const [status, setStatus] = useState(initialCombo?.status || 'Draft');
  const [comboPrice, setComboPrice] = useState(
    initialCombo?.comboPrice !== undefined ? String(initialCombo.comboPrice) : ''
  );

  // Selected items: [{ productId, product, quantity, allowSizeSelection, allowColorSelection }]
  const [selectedItems, setSelectedItems] = useState(() => {
    if (!initialCombo?.items) return [];
    return initialCombo.items
      .filter((it) => it.productId)
      .map((it) => ({
        productId: String(it.productId._id || it.productId),
        product: typeof it.productId === 'object' ? it.productId : null,
        quantity: it.quantity || 1,
        allowSizeSelection: it.allowSizeSelection !== false,
        allowColorSelection: it.allowColorSelection !== false,
      }));
  });

  useEffect(() => {
    async function loadProducts() {
      try {
        setLoadingProducts(true);
        const res = await fetch('/api/products?limit=200&includeInactive=true');
        const data = await res.json();
        if (data.success) {
          const list = data.products || [];
          setAllProducts(list);

          // Hydrate any initial items that didn't have full product objects
          setSelectedItems((prev) =>
            prev.map((item) => {
              const found = list.find((p) => String(p._id) === String(item.productId));
              return found ? { ...item, product: found } : item;
            })
          );
        }
      } catch (e) {
        console.error(e);
        addToast('Failed to load product catalog', 'error');
      } finally {
        setLoadingProducts(false);
      }
    }
    loadProducts();
  }, []);

  const filteredCatalog = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return allProducts.filter((p) => {
      if (!q) return true;
      return (
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.category || '').toLowerCase().includes(q) ||
        String(p.sku || '').toLowerCase().includes(q)
      );
    });
  }, [allProducts, productSearch]);

  const selectedProductIds = useMemo(
    () => new Set(selectedItems.map((i) => String(i.productId))),
    [selectedItems]
  );

  const originalPrice = useMemo(() => {
    return selectedItems.reduce((sum, item) => {
      const unit = Number(item.product?.price || 0);
      return sum + unit * Number(item.quantity || 1);
    }, 0);
  }, [selectedItems]);

  const parsedComboPrice = Number(comboPrice);
  const isPriceValid =
    Number.isFinite(parsedComboPrice) &&
    parsedComboPrice > 0 &&
    (originalPrice === 0 || parsedComboPrice <= originalPrice);

  const discountAmount = isPriceValid ? Math.max(0, originalPrice - parsedComboPrice) : 0;
  const discountPercentage =
    isPriceValid && originalPrice > 0
      ? Math.round((discountAmount / originalPrice) * 100)
      : 0;

  const handleAddProduct = (prod) => {
    const pid = String(prod._id);
    if (selectedProductIds.has(pid)) {
      addToast(`"${prod.name}" is already in this combo`, 'info');
      return;
    }
    const hasSizes = Array.isArray(prod.sizes) && prod.sizes.length > 0;
    const hasColors = Array.isArray(prod.colors) && prod.colors.length > 0;

    setSelectedItems((prev) => [
      ...prev,
      {
        productId: pid,
        product: prod,
        quantity: 1,
        allowSizeSelection: hasSizes,
        allowColorSelection: hasColors,
      },
    ]);

    if (!image && prod.images?.[0]) {
      setImage(prod.images[0]);
    }
  };

  const handleRemoveProduct = (pid) => {
    setSelectedItems((prev) => prev.filter((item) => item.productId !== pid));
  };

  const handleItemChange = (pid, field, value) => {
    setSelectedItems((prev) =>
      prev.map((item) => (item.productId === pid ? { ...item, [field]: value } : item))
    );
  };

  const handleCoverUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploadingImage(true);
      const reader = new FileReader();
      reader.onload = async (ev) => {
        try {
          const res = await fetch('/api/upload', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ file: ev.target.result, folder: 'grizzle_combos' }),
          });
          const data = await res.json();
          if (data.success && data.url) {
            setImage(data.url);
            addToast('Combo cover image uploaded!', 'success');
          } else {
            addToast(data.message || 'Image upload failed', 'error');
          }
        } catch (err) {
          addToast('Upload error', 'error');
        } finally {
          setUploadingImage(false);
        }
      };
      reader.readAsDataURL(file);
    } catch (err) {
      setUploadingImage(false);
      addToast('Failed to read image file', 'error');
    }
  };

  const handleSubmit = async (targetStatus) => {
    if (!name.trim()) {
      addToast('Please enter a combo name', 'error');
      return;
    }
    if (!description.trim()) {
      addToast('Please enter a combo description', 'error');
      return;
    }
    if (selectedItems.length < 2) {
      addToast('Please select at least 2 products to create a combo', 'error');
      return;
    }
    if (!Number.isFinite(parsedComboPrice) || parsedComboPrice <= 0) {
      addToast('Combo price must be a positive number', 'error');
      return;
    }
    if (parsedComboPrice > originalPrice) {
      addToast(`Combo price (₹${parsedComboPrice}) cannot exceed original total (₹${originalPrice})`, 'error');
      return;
    }
    if (startDate && endDate && new Date(startDate) > new Date(endDate)) {
      addToast('End date must be after start date', 'error');
      return;
    }

    const finalStatus = targetStatus || status;

    try {
      setSaving(true);
      const payload = {
        name: name.trim(),
        description: description.trim(),
        image: image.trim(),
        startDate: startDate || null,
        endDate: endDate || null,
        status: finalStatus,
        comboPrice: parsedComboPrice,
        items: selectedItems.map((it) => ({
          productId: it.productId,
          quantity: Math.max(1, parseInt(it.quantity || 1, 10)),
          allowSizeSelection: Boolean(it.allowSizeSelection),
          allowColorSelection: Boolean(it.allowColorSelection),
        })),
      };

      const url = isEdit && initialCombo?._id ? `/api/admin/combos/${initialCombo._id}` : '/api/admin/combos';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (data.success) {
        addToast(data.message || `Combo ${isEdit ? 'updated' : 'saved'}!`, 'success');
        router.push('/admin/combos');
      } else {
        addToast(data.message || 'Failed to save combo', 'error');
      }
    } catch (e) {
      addToast('Network error saving combo', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="combo-form-wrapper">
      <div className="top-bar mb-4">
        <div>
          <Link href="/admin/combos" className="btn btn-secondary btn-sm mb-2">
            <ArrowLeft size={15} /> Back to Combos
          </Link>
          <h1 className="m-0">{isEdit ? `Edit Combo: ${initialCombo?.name}` : 'Create Customizable Combo Offer'}</h1>
          <p className="subtext mt-1">
            Bundle multiple fixed products at a special price while allowing customers to choose size &amp; colour per item.
          </p>
        </div>
      </div>

      {/* SECTION 1: BASIC INFORMATION */}
      <section className="form-section glass-panel mb-4">
        <div className="sec-header">
          <Info size={18} color="var(--accent-primary)" />
          <h2>Section 1 — Basic Information</h2>
        </div>

        <div className="sec-grid mt-3">
          <div className="col-span-2">
            <label className="form-label">Combo Name *</label>
            <input
              type="text"
              placeholder="e.g. Summer Streetwear Combo"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="form-input"
              required
            />
          </div>

          <div className="col-span-2">
            <label className="form-label">Description *</label>
            <textarea
              rows={3}
              placeholder="Describe what's included in this bundle and why customers love it..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="form-input"
              required
            />
          </div>

          <div>
            <label className="form-label">Combo Cover Image URL</label>
            <div className="d-flex gap-2">
              <input
                type="text"
                placeholder="https://... or upload image"
                value={image}
                onChange={(e) => setImage(e.target.value)}
                className="form-input"
              />
              <label className="btn btn-secondary btn-sm upload-lbl">
                <Upload size={15} /> {uploadingImage ? 'Uploading...' : 'Upload'}
                <input type="file" accept="image/*" hidden onChange={handleCoverUpload} disabled={uploadingImage} />
              </label>
            </div>
            {image && (
              <div className="cover-preview mt-2">
                <img src={image} alt="Combo Cover" />
              </div>
            )}
          </div>

          <div>
            <label className="form-label">Status</label>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="form-select">
              <option value="Draft">Draft (Hidden from customers)</option>
              <option value="Active">Active (Live on storefront)</option>
              <option value="Inactive">Inactive (Paused)</option>
              {isEdit && <option value="Archived">Archived</option>}
            </select>

            <div className="dates-row mt-3">
              <div>
                <label className="form-label">Start Date (Optional)</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="form-input"
                />
              </div>
              <div>
                <label className="form-label">End Date (Optional)</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="form-input"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: PRODUCT SELECTION */}
      <section className="form-section glass-panel mb-4">
        <div className="sec-header">
          <Package size={18} color="var(--accent-primary)" />
          <h2>Section 2 — Fixed Product Selection ({selectedItems.length} selected)</h2>
        </div>
        <p className="subtext mb-3">
          Select at least 2 existing products. Customers cannot remove or swap these products, only choose each product&apos;s size &amp; colour.
        </p>

        <div className="picker-grid">
          {/* Catalog Picker */}
          <div className="catalog-pane">
            <div className="search-bar mb-2">
              <Search size={15} />
              <input
                type="text"
                placeholder="Search existing products..."
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                className="form-input"
              />
            </div>

            <div className="catalog-list">
              {loadingProducts ? (
                <div className="p-3 text-muted">Loading products...</div>
              ) : filteredCatalog.length === 0 ? (
                <div className="p-3 text-muted">No matching products found.</div>
              ) : (
                filteredCatalog.map((prod) => {
                  const alreadyAdded = selectedProductIds.has(String(prod._id));
                  return (
                    <div key={prod._id} className={`catalog-row ${alreadyAdded ? 'added' : ''}`}>
                      <img src={prod.images?.[0] || '/logo2.png'} alt={prod.name} />
                      <div className="cat-info">
                        <strong>{prod.name}</strong>
                        <span>
                          ₹{prod.price} &bull; Stock: {prod.stock}
                          {prod.isActive === false ? ' (Inactive)' : ''}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={alreadyAdded}
                        onClick={() => handleAddProduct(prod)}
                        className={`btn btn-sm ${alreadyAdded ? 'btn-secondary' : 'btn-primary'}`}
                      >
                        {alreadyAdded ? 'Added' : <><Plus size={14} /> Add</>}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Selected Products List */}
          <div className="selected-pane">
            <h4 className="mb-2" style={{ fontSize: '0.9rem' }}>Included in This Combo</h4>
            {selectedItems.length === 0 ? (
              <div className="empty-selected">
                Select products from the left to build your combo bundle.
              </div>
            ) : (
              <div className="selected-list">
                {selectedItems.map((item, idx) => {
                  const prod = item.product;
                  return (
                    <div key={item.productId} className="selected-card">
                      <span className="idx-badge">#{idx + 1}</span>
                      <img src={prod?.images?.[0] || '/logo2.png'} alt={prod?.name || 'Product'} />
                      <div className="sel-info">
                        <strong>{prod?.name || item.productId}</strong>
                        <span>Unit Price: ₹{prod?.price || 0}</span>
                        {prod?.isActive === false && (
                          <span className="warn-tag"><AlertCircle size={12} /> Product currently inactive</span>
                        )}
                      </div>
                      <div className="qty-wrap">
                        <label>Qty</label>
                        <input
                          type="number"
                          min="1"
                          max="20"
                          value={item.quantity}
                          onChange={(e) =>
                            handleItemChange(item.productId, 'quantity', Math.max(1, parseInt(e.target.value || 1, 10)))
                          }
                          className="form-input qty-input"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveProduct(item.productId)}
                        className="btn btn-danger btn-sm"
                        title="Remove from combo"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* SECTION 3: PRICING */}
      <section className="form-section glass-panel mb-4">
        <div className="sec-header">
          <DollarSign size={18} color="var(--accent-primary)" />
          <h2>Section 3 — Combo Pricing &amp; Savings</h2>
        </div>

        <div className="pricing-grid mt-3">
          <div className="price-box">
            <span>Auto-Calculated Original Total</span>
            <strong>₹{originalPrice.toLocaleString('en-IN')}</strong>
          </div>

          <div className="price-input-box">
            <label className="form-label">Discounted Combo Price (₹) *</label>
            <input
              type="number"
              min="1"
              step="1"
              placeholder="e.g. 4999"
              value={comboPrice}
              onChange={(e) => setComboPrice(e.target.value)}
              className="form-input"
              required
            />
            {comboPrice !== '' && !isPriceValid && (
              <span className="error-txt">
                Must be &gt; 0 and ≤ original total (₹{originalPrice}).
              </span>
            )}
          </div>

          <div className="price-box">
            <span>Customer Discount Amount</span>
            <strong style={{ color: '#10b981' }}>₹{discountAmount.toLocaleString('en-IN')}</strong>
          </div>

          <div className="price-box">
            <span>Discount Percentage</span>
            <strong style={{ color: 'var(--accent-primary)' }}>{discountPercentage}% OFF</strong>
          </div>
        </div>
      </section>

      {/* SECTION 4: VARIANT CONFIGURATION */}
      <section className="form-section glass-panel mb-4">
        <div className="sec-header">
          <Sliders size={18} color="var(--accent-primary)" />
          <h2>Section 4 — Variant Configuration (Loaded from Product Database)</h2>
        </div>
        <p className="subtext mb-3">
          Variants are loaded directly from each existing product. Enable independent customer selection where applicable.
        </p>

        {selectedItems.length === 0 ? (
          <div className="text-muted">Add products in Section 2 to configure variant selections.</div>
        ) : (
          <div className="variant-config-list">
            {selectedItems.map((item) => {
              const prod = item.product;
              const sizes = Array.isArray(prod?.sizes) ? prod.sizes : [];
              const colors = Array.isArray(prod?.colors) ? prod.colors : [];
              return (
                <div key={item.productId} className="var-row">
                  <div className="var-prod-head">
                    <strong>{prod?.name} (Qty: {item.quantity})</strong>
                    <span className="subtext">
                      Available in DB: {sizes.length > 0 ? `Sizes [${sizes.join(', ')}]` : 'No sizes'} &bull;{' '}
                      {colors.length > 0 ? `Colours [${colors.map((c) => c.name).join(', ')}]` : 'No colours'}
                    </span>
                  </div>
                  <div className="var-toggles">
                    <label className={`toggle-lbl ${sizes.length === 0 ? 'disabled' : ''}`}>
                      <input
                        type="checkbox"
                        disabled={sizes.length === 0}
                        checked={sizes.length > 0 && item.allowSizeSelection}
                        onChange={(e) => handleItemChange(item.productId, 'allowSizeSelection', e.target.checked)}
                      />
                      <span>Allow Size Selection {sizes.length === 0 ? '(N/A)' : ''}</span>
                    </label>
                    <label className={`toggle-lbl ${colors.length === 0 ? 'disabled' : ''}`}>
                      <input
                        type="checkbox"
                        disabled={colors.length === 0}
                        checked={colors.length > 0 && item.allowColorSelection}
                        onChange={(e) => handleItemChange(item.productId, 'allowColorSelection', e.target.checked)}
                      />
                      <span>Allow Colour Selection {colors.length === 0 ? '(N/A)' : ''}</span>
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* SECTION 5: PUBLISHING */}
      <section className="form-section glass-panel">
        <div className="sec-header">
          <CheckCircle2 size={18} color="var(--accent-primary)" />
          <h2>Section 5 — Preview &amp; Publishing</h2>
        </div>

        <div className="publish-actions mt-3">
          <button type="button" onClick={() => setPreviewOpen(true)} className="btn btn-secondary">
            <Eye size={16} /> Preview Combo
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => handleSubmit('Draft')}
            className="btn btn-secondary"
          >
            <Save size={16} /> Save as Draft
          </button>

          {isEdit ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSubmit(status)}
              className="btn btn-primary"
            >
              <CheckCircle2 size={16} /> {saving ? 'Updating...' : 'Update Combo'}
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSubmit('Active')}
              className="btn btn-primary"
            >
              <CheckCircle2 size={16} /> {saving ? 'Publishing...' : 'Publish Combo'}
            </button>
          )}
        </div>
      </section>

      {/* PREVIEW MODAL */}
      {previewOpen && (
        <div className="modal-overlay" onClick={() => setPreviewOpen(false)}>
          <div className="preview-modal glass-panel" onClick={(e) => e.stopPropagation()}>
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h3 className="m-0">Customer Combo Preview</h3>
              <button onClick={() => setPreviewOpen(false)} className="btn btn-secondary btn-sm">
                <X size={16} />
              </button>
            </div>
            <div className="preview-body">
              {image && <img src={image} alt={name} className="preview-cover" />}
              <div className="mt-3">
                <span className="badge badge-primary">{discountPercentage}% OFF BUNDLE</span>
                <h2 className="mt-2 mb-1">{name || 'Untitled Combo'}</h2>
                <p className="subtext">{description || 'No description provided yet.'}</p>
                <div className="d-flex align-items-center gap-3 mt-2 mb-3">
                  <strong style={{ fontSize: '1.5rem', color: 'var(--accent-primary)' }}>
                    ₹{parsedComboPrice > 0 ? parsedComboPrice : 0}
                  </strong>
                  <span style={{ textDecoration: 'line-through', color: 'var(--text-muted)' }}>
                    ₹{originalPrice}
                  </span>
                  <span style={{ color: '#10b981', fontWeight: 700 }}>
                    Save ₹{discountAmount}
                  </span>
                </div>
                <h4 style={{ fontSize: '0.9rem' }}>Included Fixed Products:</h4>
                <ul className="preview-items">
                  {selectedItems.map((it) => (
                    <li key={it.productId}>
                      <strong>{it.product?.name}</strong> (Qty {it.quantity}) —{' '}
                      {it.allowSizeSelection && it.product?.sizes?.length ? `Sizes: ${it.product.sizes.join('/')}` : 'Fixed Size'}
                      {' • '}
                      {it.allowColorSelection && it.product?.colors?.length ? `Colours: ${it.product.colors.map((c) => c.name).join(', ')}` : 'Fixed Colour'}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      <style jsx>{`
        .top-bar { margin-bottom: 1.5rem; }
        .form-section { padding: 1.5rem; border-radius: var(--radius-lg); margin-bottom: 1.5rem; }
        .sec-header { display: flex; align-items: center; gap: 0.6rem; margin-bottom: 0.5rem; }
        .sec-header h2 { margin: 0; font-size: 1.15rem; }
        .subtext { font-size: 0.82rem; color: var(--text-muted); margin: 0 0 0.75rem; }
        .sec-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-top: 0.75rem; }
        .col-span-2 { grid-column: span 2; }
        .dates-row { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; margin-top: 0.85rem; }
        .upload-lbl { cursor: pointer; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
        .cover-preview img { width: 120px; height: 140px; object-fit: cover; border-radius: 10px; border: 1px solid var(--border-color); }

        .picker-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1.25rem; }
        .search-bar { display: flex; align-items: center; gap: 0.5rem; background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 10px; padding: 0 0.75rem; }
        .search-bar input { border: none; background: transparent; }
        .catalog-list { max-height: 360px; overflow-y: auto; display: flex; flex-direction: column; gap: 0.5rem; }
        .catalog-row { display: flex; align-items: center; gap: 0.75rem; padding: 0.55rem; border-radius: 10px; background: var(--bg-tertiary); border: 1px solid var(--border-color); }
        .catalog-row.added { opacity: 0.65; }
        .catalog-row img { width: 44px; height: 52px; object-fit: cover; border-radius: 6px; }
        .cat-info { flex: 1; min-width: 0; }
        .cat-info strong { display: block; font-size: 0.84rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .cat-info span { font-size: 0.75rem; color: var(--text-muted); }

        .empty-selected { padding: 2rem; text-align: center; border: 1.5px dashed var(--border-color); border-radius: 12px; color: var(--text-muted); font-size: 0.85rem; }
        .selected-list { display: flex; flex-direction: column; gap: 0.65rem; max-height: 390px; overflow-y: auto; }
        .selected-card { display: flex; align-items: center; gap: 0.75rem; padding: 0.65rem; border-radius: 10px; background: var(--bg-tertiary); border: 1px solid var(--border-color); }
        .idx-badge { font-weight: 800; font-size: 0.75rem; color: var(--accent-primary); }
        .selected-card img { width: 44px; height: 52px; object-fit: cover; border-radius: 6px; }
        .sel-info { flex: 1; min-width: 0; }
        .sel-info strong { display: block; font-size: 0.85rem; }
        .sel-info span { display: block; font-size: 0.75rem; color: var(--text-muted); }
        .warn-tag { color: #f59e0b !important; display: flex !important; align-items: center; gap: 4px; font-weight: 700; }
        .qty-wrap { display: flex; flex-direction: column; align-items: center; gap: 2px; }
        .qty-wrap label { font-size: 0.68rem; color: var(--text-muted); font-weight: 700; }
        .qty-input { width: 64px; text-align: center; padding: 0.35rem; }

        .pricing-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1rem; align-items: start; }
        .price-box { background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 12px; padding: 0.9rem; }
        .price-box span { display: block; font-size: 0.75rem; color: var(--text-muted); font-weight: 600; }
        .price-box strong { font-size: 1.35rem; font-weight: 800; }
        .error-txt { color: #ef4444; font-size: 0.75rem; font-weight: 600; display: block; margin-top: 4px; }

        .variant-config-list { display: flex; flex-direction: column; gap: 0.75rem; }
        .var-row { display: flex; align-items: center; justify-content: space-between; gap: 1rem; flex-wrap: wrap; padding: 0.85rem 1rem; border-radius: 10px; background: var(--bg-tertiary); border: 1px solid var(--border-color); }
        .var-prod-head strong { display: block; font-size: 0.9rem; }
        .var-toggles { display: flex; gap: 1rem; flex-wrap: wrap; }
        .toggle-lbl { display: flex; align-items: center; gap: 0.45rem; font-size: 0.82rem; font-weight: 700; cursor: pointer; }
        .toggle-lbl.disabled { opacity: 0.5; cursor: not-allowed; }

        .publish-actions { display: flex; gap: 0.85rem; flex-wrap: wrap; justify-content: flex-end; }

        .modal-overlay { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.7); backdrop-filter: blur(6px); z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 1rem; }
        .preview-modal { width: 100%; max-width: 580px; max-height: 85vh; overflow-y: auto; border-radius: 20px; padding: 1.5rem; }
        .preview-cover { width: 100%; max-height: 260px; object-fit: cover; border-radius: 12px; }
        .preview-items { padding-left: 1.2rem; font-size: 0.85rem; display: flex; flex-direction: column; gap: 0.35rem; }

        @media (max-width: 900px) {
          .sec-grid, .picker-grid, .pricing-grid { grid-template-columns: 1fr; }
          .col-span-2 { grid-column: span 1; }
        }
      `}</style>
    </div>
  );
}

