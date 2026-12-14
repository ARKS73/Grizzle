'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  Tag,
  Plus,
  CheckCircle2,
  XCircle,
  Power,
  Trash2,
  Users,
  ShoppingBag,
  TrendingUp,
  Eye,
  X,
  Search,
  Download,
  ExternalLink,
  Percent,
} from 'lucide-react';
import { useToast } from '@/components/ui/Toast';

export default function AdminCouponsPage() {
  const { addToast } = useToast();
  const [coupons, setCoupons] = useState([]);
  const [unlinkedStats, setUnlinkedStats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState(null);

  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState('percentage');
  const [discountValue, setDiscountValue] = useState('');
  const [minPurchase, setMinPurchase] = useState('30');
  const [expirationDate, setExpirationDate] = useState('2028-12-31');
  const [isOneTimePerUser, setIsOneTimePerUser] = useState(false);

  // Offer Code Usage Modal State
  const [usageModalOpen, setUsageModalOpen] = useState(false);
  const [usageLoading, setUsageLoading] = useState(false);
  const [usageData, setUsageData] = useState(null);
  const [buyerSearch, setBuyerSearch] = useState('');
  const [buyerStatusFilter, setBuyerStatusFilter] = useState('ALL');

  const fetchCoupons = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/coupons');
      const data = await res.json();
      if (data.success) {
        setCoupons(data.coupons || []);
        setUnlinkedStats(data.unlinkedOfferStats || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCoupons();
  }, []);

  const kpiSummary = useMemo(() => {
    const allStats = [
      ...coupons.map((c) => c.analytics || {}),
      ...unlinkedStats,
    ];
    return {
      totalRedemptions: allStats.reduce((sum, s) => sum + (s.usageCount || 0), 0),
      totalDiscountGiven: allStats.reduce((sum, s) => sum + (s.totalDiscountGiven || 0), 0),
      totalRevenue: allStats.reduce((sum, s) => sum + (s.totalRevenue || 0), 0),
      activeCount: coupons.filter((c) => c.isActive).length,
    };
  }, [coupons, unlinkedStats]);

  const handleOpenUsageModal = async (identifier) => {
    setUsageModalOpen(true);
    setUsageLoading(true);
    setUsageData(null);
    setBuyerSearch('');
    setBuyerStatusFilter('ALL');

    try {
      const res = await fetch(`/api/coupons/${encodeURIComponent(identifier)}/usage`);
      const data = await res.json();
      if (data.success) {
        setUsageData(data);
      } else {
        addToast(data.message || 'Failed to load offer code analytics', 'error');
        setUsageModalOpen(false);
      }
    } catch (e) {
      addToast('Error loading offer code analytics', 'error');
      setUsageModalOpen(false);
    } finally {
      setUsageLoading(false);
    }
  };

  const filteredBuyerOrders = useMemo(() => {
    if (!usageData?.orders) return [];
    const q = buyerSearch.trim().toLowerCase();
    return usageData.orders.filter((o) => {
      if (buyerStatusFilter !== 'ALL' && o.status !== buyerStatusFilter) return false;
      if (!q) return true;
      return (
        String(o.invoiceNumber || '').toLowerCase().includes(q) ||
        String(o.customerName || '').toLowerCase().includes(q) ||
        String(o.customerEmail || '').toLowerCase().includes(q) ||
        String(o.customerPhone || '').toLowerCase().includes(q) ||
        String(o.city || '').toLowerCase().includes(q)
      );
    });
  }, [usageData, buyerSearch, buyerStatusFilter]);

  const handleExportCsv = () => {
    if (!usageData || filteredBuyerOrders.length === 0) return;
    const headers = ['Invoice', 'Date', 'Customer', 'Email', 'Phone', 'City', 'Status', 'Subtotal', 'Discount', 'Total Paid'];
    const rows = filteredBuyerOrders.map((o) => [
      o.invoiceNumber,
      new Date(o.createdAt).toLocaleString('en-IN'),
      o.customerName,
      o.customerEmail,
      o.customerPhone,
      o.city,
      o.status,
      o.itemsPrice,
      o.discountAmount,
      o.totalPrice,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `offer-code-${usageData.code}-buyers.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateCoupon = async (e) => {
    e.preventDefault();
    if (!code || !discountValue) return;

    try {
      const res = await fetch('/api/coupons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          discountType,
          discountValue: parseFloat(discountValue),
          minPurchase: parseFloat(minPurchase || 0),
          expirationDate: expirationDate ? new Date(expirationDate) : new Date('2028-12-31'),
          isOneTimePerUser,
        }),
      });

      const data = await res.json();
      if (data.success) {
        addToast('Coupon code created successfully!', 'success');
        setCode('');
        setDiscountValue('');
        setIsOneTimePerUser(false);
        fetchCoupons();
      } else {
        addToast(data.message || 'Error creating coupon', 'error');
      }
    } catch (e) {
      addToast('Error creating coupon', 'error');
    }
  };

  const handleToggleCouponStatus = async (coupon) => {
    try {
      const res = await fetch(`/api/coupons/${coupon._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !coupon.isActive }),
      });
      const data = await res.json();
      if (data.success) {
        addToast(data.message || `Coupon ${coupon.isActive ? 'deactivated' : 'activated'}!`, 'success');
        fetchCoupons();
      } else {
        addToast(data.message || 'Error updating coupon', 'error');
      }
    } catch (e) {
      addToast('Error updating coupon', 'error');
    }
  };

  const handleDeleteCoupon = async (coupon) => {
    const couponId = coupon._id;
    const couponCode = coupon.code || 'this coupon';
    if (!confirm(`Are you sure you want to permanently delete promo code "${couponCode}"?`)) return;

    try {
      setDeletingId(couponId);
      const res = await fetch(`/api/coupons/${couponId}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        addToast(`Promo code "${couponCode}" deleted!`, 'success');
        fetchCoupons();
      } else {
        addToast(data.message || 'Error deleting coupon', 'error');
      }
    } catch (e) {
      addToast('Error deleting coupon', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="admin-coupons-wrapper">
      <div className="page-header mb-4">
        <div>
          <h1>Promotions &amp; Offer Code Analytics</h1>
          <p>Create discount codes and track exactly how many customers purchased using each specific offer code.</p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="kpi-grid mb-4">
        <div className="kpi-card glass-panel">
          <div className="kpi-icon kpi-blue"><ShoppingBag size={20} /></div>
          <div>
            <span className="kpi-label">Total Offer Purchases</span>
            <h3 className="kpi-value">{kpiSummary.totalRedemptions}</h3>
          </div>
        </div>
        <div className="kpi-card glass-panel">
          <div className="kpi-icon kpi-green"><TrendingUp size={20} /></div>
          <div>
            <span className="kpi-label">Offer-Driven Revenue</span>
            <h3 className="kpi-value">₹{kpiSummary.totalRevenue.toLocaleString('en-IN')}</h3>
          </div>
        </div>
        <div className="kpi-card glass-panel">
          <div className="kpi-icon kpi-amber"><Percent size={20} /></div>
          <div>
            <span className="kpi-label">Total Discount Given</span>
            <h3 className="kpi-value">₹{kpiSummary.totalDiscountGiven.toLocaleString('en-IN')}</h3>
          </div>
        </div>
        <div className="kpi-card glass-panel">
          <div className="kpi-icon kpi-purple"><Tag size={20} /></div>
          <div>
            <span className="kpi-label">Active Offer Codes</span>
            <h3 className="kpi-value">{kpiSummary.activeCount} / {coupons.length}</h3>
          </div>
        </div>
      </div>

      <div className="coupons-grid">
        <div className="add-card glass-panel">
          <h3>Create New Promo Code</h3>
          <form onSubmit={handleCreateCoupon} className="mt-3">
            <div className="form-group">
              <label className="form-label">Coupon Code *</label>
              <input
                type="text"
                placeholder="e.g. SUMMER50"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                required
                className="form-input"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Discount Type</label>
              <select
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value)}
                className="form-select"
              >
                <option value="percentage">Percentage (%) OFF</option>
                <option value="fixed">Fixed Amount (₹) OFF</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Discount Value *</label>
              <input
                type="number"
                min="1"
                placeholder="e.g. 15 for 15% or 100 for ₹100"
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                required
                className="form-input"
              />
            </div>

            <div className="form-group mb-2">
              <label className="form-label">Min Purchase Requirement (₹)</label>
              <input
                type="number"
                min="0"
                value={minPurchase}
                onChange={(e) => setMinPurchase(e.target.value)}
                className="form-input"
              />
            </div>

            <div className="form-group mb-2">
              <label className="form-label">Expiration Date</label>
              <input
                type="date"
                value={expirationDate}
                onChange={(e) => setExpirationDate(e.target.value)}
                className="form-input"
              />
            </div>

            <div className="form-group mb-3">
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                <input
                  type="checkbox"
                  checked={isOneTimePerUser}
                  onChange={(e) => setIsOneTimePerUser(e.target.checked)}
                  style={{ width: '16px', height: '16px', accentColor: 'var(--accent-primary)', cursor: 'pointer' }}
                />
                <span>⚡ One-Time Use Per Customer (First Order Only)</span>
              </label>
            </div>

            <button type="submit" className="btn btn-primary w-100 mt-2">
              <Plus size={16} /> Save Coupon Code
            </button>
          </form>
        </div>

        <div className="table-card glass-panel">
          <h3>Promo Codes &amp; Usage Breakdown</h3>
          <div className="table-responsive mt-3">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Discount</th>
                  <th>Min Spend</th>
                  <th>Purchased</th>
                  <th>Unique Buyers</th>
                  <th>Revenue</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right', minWidth: '230px' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={8}>Loading coupons...</td></tr>
                ) : coupons.length === 0 ? (
                  <tr><td colSpan={8} className="text-center py-4 text-muted">No promo codes created yet.</td></tr>
                ) : (
                  coupons.map((coupon) => {
                    const stats = coupon.analytics || {};
                    return (
                      <tr key={coupon._id || coupon.code}>
                        <td data-label="Code">
                          <strong className="code-tag">{coupon.code}</strong>
                          {coupon.isOneTimePerUser && (
                            <span className="sub-tag">⚡ 1-Time</span>
                          )}
                        </td>
                        <td data-label="Discount">
                          {coupon.discountType === 'percentage' ? `${coupon.discountValue}%` : `₹${coupon.discountValue}`} OFF
                        </td>
                        <td data-label="Min Spend">₹{coupon.minPurchase}</td>
                        <td data-label="Purchased">
                          <strong style={{ color: 'var(--accent-primary)' }}>{stats.usageCount || 0} orders</strong>
                          {stats.cancelledCount > 0 && (
                            <span className="sub-muted">({stats.cancelledCount} cancelled)</span>
                          )}
                        </td>
                        <td data-label="Unique Buyers">
                          <span className="buyer-pill">
                            <Users size={12} /> {stats.uniqueCustomersCount || 0}
                          </span>
                        </td>
                        <td data-label="Revenue">
                          <strong>₹{(stats.totalRevenue || 0).toLocaleString('en-IN')}</strong>
                          {(stats.totalDiscountGiven || 0) > 0 && (
                            <span className="sub-muted">Disc: ₹{stats.totalDiscountGiven}</span>
                          )}
                        </td>
                        <td data-label="Status">
                          {coupon.isActive ? (
                            <span className="badge badge-success"><CheckCircle2 size={12} /> Active</span>
                          ) : (
                            <span className="badge badge-danger"><XCircle size={12} /> Deactivated</span>
                          )}
                        </td>
                        <td data-label="Actions" className="actions-cell" style={{ minWidth: '230px' }}>
                          <div className="action-buttons-group">
                            <button
                              onClick={() => handleOpenUsageModal(coupon._id)}
                              className="btn btn-sm btn-view-buyers"
                              title="View all customers & orders that used this offer code"
                            >
                              <Eye size={13} /> Buyers ({stats.usageCount || 0})
                            </button>
                            <button
                              onClick={() => handleToggleCouponStatus(coupon)}
                              className={`btn btn-sm ${coupon.isActive ? 'btn-deactivate' : 'btn-activate'}`}
                              title={coupon.isActive ? 'Deactivate Coupon' : 'Activate Coupon'}
                            >
                              <Power size={13} /> {coupon.isActive ? 'Off' : 'On'}
                            </button>
                            <button
                              onClick={() => handleDeleteCoupon(coupon)}
                              className="btn btn-sm btn-delete-coupon"
                              disabled={deletingId === coupon._id}
                              title="Delete Promo Code permanently"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {unlinkedStats.length > 0 && (
            <div className="mt-4 pt-3" style={{ borderTop: '1px solid var(--border-color)' }}>
              <h4 style={{ fontSize: '0.9rem', fontWeight: 800, marginBottom: '0.75rem' }}>
                Legacy / Deleted Offer Codes Found in Orders
              </h4>
              <div className="unlinked-list">
                {unlinkedStats.map((u) => (
                  <div key={u.code} className="unlinked-chip">
                    <strong className="code-tag">{u.code}</strong>
                    <span>{u.usageCount} orders &bull; {u.uniqueCustomersCount} buyers &bull; ₹{u.totalRevenue.toLocaleString('en-IN')}</span>
                    <button
                      onClick={() => handleOpenUsageModal(u.code)}
                      className="btn btn-sm btn-view-buyers"
                    >
                      <Eye size={12} /> View Buyers
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Offer Code Buyers / Usage Analytics Modal */}
      {usageModalOpen && (
        <div className="modal-overlay" onClick={() => setUsageModalOpen(false)}>
          <div className="usage-modal glass-panel" onClick={(e) => e.stopPropagation()}>
            <div className="usage-modal-header">
              <div>
                <h2 className="m-0 d-flex align-items-center gap-2" style={{ fontSize: '1.25rem' }}>
                  <Tag size={18} color="var(--accent-primary)" />
                  Offer Code Report: <span className="code-tag">{usageData?.code || '...'}</span>
                </h2>
                <p className="m-0 mt-1" style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Detailed list of every customer purchase made with this specific offer code.
                </p>
              </div>
              <div className="d-flex align-items-center gap-2">
                {usageData?.orders?.length > 0 && (
                  <button onClick={handleExportCsv} className="btn btn-secondary btn-sm">
                    <Download size={14} /> Export CSV
                  </button>
                )}
                <button onClick={() => setUsageModalOpen(false)} className="close-modal-btn">
                  <X size={18} />
                </button>
              </div>
            </div>

            {usageLoading ? (
              <div className="p-5 text-center text-muted">Loading purchase analytics...</div>
            ) : usageData ? (
              <>
                <div className="modal-stats-row">
                  <div className="m-stat">
                    <span>Valid Orders</span>
                    <strong>{usageData.summary.validOrdersCount}</strong>
                  </div>
                  <div className="m-stat">
                    <span>Unique Customers</span>
                    <strong>{usageData.summary.uniqueCustomersCount}</strong>
                  </div>
                  <div className="m-stat">
                    <span>Total Discount Given</span>
                    <strong style={{ color: '#f59e0b' }}>₹{usageData.summary.totalDiscountGiven.toLocaleString('en-IN')}</strong>
                  </div>
                  <div className="m-stat">
                    <span>Total Revenue</span>
                    <strong style={{ color: '#10b981' }}>₹{usageData.summary.totalRevenueGenerated.toLocaleString('en-IN')}</strong>
                  </div>
                  <div className="m-stat">
                    <span>Cancelled</span>
                    <strong style={{ color: '#ef4444' }}>{usageData.summary.cancelledOrdersCount}</strong>
                  </div>
                </div>

                <div className="modal-filter-row">
                  <div className="search-wrap">
                    <Search size={14} />
                    <input
                      type="text"
                      placeholder="Search by customer name, email, phone, city or invoice #..."
                      value={buyerSearch}
                      onChange={(e) => setBuyerSearch(e.target.value)}
                      className="form-input"
                    />
                  </div>
                  <select
                    value={buyerStatusFilter}
                    onChange={(e) => setBuyerStatusFilter(e.target.value)}
                    className="form-select"
                    style={{ width: '160px' }}
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="Pending">Pending</option>
                    <option value="Processing">Processing</option>
                    <option value="Shipped">Shipped</option>
                    <option value="Delivered">Delivered</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                </div>

                <div className="modal-table-wrap">
                  {filteredBuyerOrders.length === 0 ? (
                    <div className="p-4 text-center text-muted">
                      No purchases found matching your filter for this offer code.
                    </div>
                  ) : (
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>Invoice #</th>
                          <th>Customer</th>
                          <th>Date</th>
                          <th>Items</th>
                          <th>Discount</th>
                          <th>Total Paid</th>
                          <th>Status</th>
                          <th>Order</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredBuyerOrders.map((ord) => (
                          <tr key={ord._id}>
                            <td><strong>#{ord.invoiceNumber}</strong></td>
                            <td>
                              <div style={{ fontWeight: 700 }}>{ord.customerName}</div>
                              <div className="sub-muted">{ord.customerEmail} &bull; {ord.customerPhone}</div>
                              {ord.city && <div className="sub-muted">{ord.city}, {ord.state}</div>}
                            </td>
                            <td>{new Date(ord.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
                            <td>{ord.itemsCount} item(s)</td>
                            <td style={{ color: '#f59e0b', fontWeight: 700 }}>-₹{Math.round(ord.discountAmount)}</td>
                            <td style={{ color: '#10b981', fontWeight: 800 }}>₹{Math.round(ord.totalPrice)}</td>
                            <td>
                              <span className={`badge ${ord.status === 'Cancelled' ? 'badge-danger' : ord.status === 'Delivered' ? 'badge-success' : 'badge-secondary'}`}>
                                {ord.status}
                              </span>
                            </td>
                            <td>
                              <Link href={`/orders/${ord._id}`} target="_blank" className="btn btn-secondary btn-sm">
                                <ExternalLink size={12} /> View
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}

      <style jsx>{`
        .kpi-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 1rem;
        }
        .kpi-card {
          display: flex;
          align-items: center;
          gap: 0.9rem;
          padding: 1.15rem 1.25rem;
          border-radius: var(--radius-lg);
        }
        .kpi-icon {
          width: 44px;
          height: 44px;
          border-radius: 12px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .kpi-blue { background: rgba(59, 130, 246, 0.14); color: #3b82f6; }
        .kpi-green { background: rgba(16, 185, 129, 0.14); color: #10b981; }
        .kpi-amber { background: rgba(245, 158, 11, 0.14); color: #f59e0b; }
        .kpi-purple { background: rgba(168, 85, 247, 0.14); color: #a855f7; }
        .kpi-label { font-size: 0.75rem; color: var(--text-muted); font-weight: 600; display: block; }
        .kpi-value { margin: 0.15rem 0 0; font-size: 1.35rem; font-weight: 800; }

        .coupons-grid { display: grid; grid-template-columns: 320px 1fr; gap: 1.75rem; align-items: start; }
        .add-card, .table-card { padding: 1.5rem; border-radius: var(--radius-lg); box-sizing: border-box; }
        .table-responsive { width: 100% !important; overflow-x: auto !important; -webkit-overflow-scrolling: touch; display: block !important; }
        .admin-table { width: 100%; border-collapse: collapse; min-width: 780px; }
        .admin-table th { padding: 0.75rem 0.65rem; border-bottom: 2px solid var(--border-color); font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-muted); font-weight: 700; text-align: left; white-space: nowrap; }
        .admin-table td { padding: 0.8rem 0.65rem; border-bottom: 1px solid var(--border-color); font-size: 0.82rem; vertical-align: middle; white-space: nowrap; }
        .code-tag { background: var(--accent-light); color: var(--accent-primary); padding: 4px 9px; border-radius: 6px; font-family: monospace; font-size: 0.85rem; font-weight: 800; white-space: nowrap !important; word-break: normal !important; display: inline-block !important; letter-spacing: 0.05em; }
        .sub-tag { display: block; font-size: 0.68rem; color: #f59e0b; font-weight: 700; margin-top: 2px; }
        .sub-muted { display: block; font-size: 0.7rem; color: var(--text-muted); }
        .buyer-pill { display: inline-flex; align-items: center; gap: 4px; background: var(--bg-tertiary); padding: 3px 8px; border-radius: 99px; font-weight: 700; font-size: 0.78rem; }
        .badge { white-space: nowrap !important; font-size: 0.72rem; font-weight: 800; padding: 4px 8px; border-radius: 6px; display: inline-flex; align-items: center; gap: 4px; }
        .action-buttons-group { display: flex; align-items: center; justify-content: flex-end; gap: 0.35rem; white-space: nowrap !important; flex-wrap: nowrap; }

        .btn-view-buyers {
          background: rgba(59, 130, 246, 0.14);
          color: #3b82f6;
          border: 1px solid rgba(59, 130, 246, 0.3);
          padding: 0.35rem 0.65rem;
          font-size: 0.75rem;
          font-weight: 700;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          border-radius: 6px;
          cursor: pointer;
        }
        .btn-view-buyers:hover { background: #3b82f6; color: #fff; }

        .btn-deactivate {
          background: rgba(239, 68, 68, 0.12);
          color: #ef4444;
          border: 1px solid rgba(239, 68, 68, 0.3);
          padding: 0.35rem 0.65rem;
          font-size: 0.75rem;
          font-weight: 700;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          border-radius: 6px;
          cursor: pointer;
        }
        .btn-deactivate:hover { background: #ef4444; color: #ffffff; }

        .btn-activate {
          background: rgba(16, 185, 129, 0.12);
          color: #10b981;
          border: 1px solid rgba(16, 185, 129, 0.3);
          padding: 0.35rem 0.65rem;
          font-size: 0.75rem;
          font-weight: 700;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          border-radius: 6px;
          cursor: pointer;
        }
        .btn-activate:hover { background: #10b981; color: #ffffff; }

        .btn-delete-coupon {
          background: rgba(239, 68, 68, 0.12);
          color: #ef4444;
          border: 1px solid rgba(239, 68, 68, 0.3);
          padding: 0.35rem 0.55rem;
          font-size: 0.75rem;
          font-weight: 700;
          display: inline-flex;
          align-items: center;
          border-radius: 6px;
          cursor: pointer;
        }
        .btn-delete-coupon:hover:not(:disabled) { background: #ef4444; color: #ffffff; }
        .btn-delete-coupon:disabled { opacity: 0.5; cursor: not-allowed; }

        .unlinked-list { display: flex; flex-wrap: wrap; gap: 0.75rem; }
        .unlinked-chip {
          display: flex;
          align-items: center;
          gap: 0.75rem;
          padding: 0.55rem 0.85rem;
          border-radius: 10px;
          background: var(--bg-tertiary);
          border: 1px solid var(--border-color);
          font-size: 0.8rem;
          flex-wrap: wrap;
        }

        .modal-overlay {
          position: fixed;
          inset: 0;
          background: rgba(0, 0, 0, 0.7);
          backdrop-filter: blur(6px);
          z-index: 1000;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 1rem;
        }
        .usage-modal {
          width: 100%;
          max-width: 960px;
          max-height: 88vh;
          display: flex;
          flex-direction: column;
          border-radius: 20px;
          padding: 1.5rem;
          overflow: hidden;
        }
        .usage-modal-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 1rem;
          padding-bottom: 1rem;
          border-bottom: 1px solid var(--border-color);
        }
        .close-modal-btn {
          background: var(--bg-tertiary);
          border: 1px solid var(--border-color);
          color: var(--text-primary);
          width: 34px;
          height: 34px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }
        .modal-stats-row {
          display: grid;
          grid-template-columns: repeat(5, 1fr);
          gap: 0.75rem;
          margin: 1rem 0;
        }
        .m-stat {
          background: var(--bg-tertiary);
          border: 1px solid var(--border-color);
          border-radius: 12px;
          padding: 0.75rem;
        }
        .m-stat span { display: block; font-size: 0.72rem; color: var(--text-muted); font-weight: 600; }
        .m-stat strong { font-size: 1.15rem; font-weight: 800; }

        .modal-filter-row {
          display: flex;
          gap: 0.75rem;
          margin-bottom: 1rem;
          align-items: center;
        }
        .search-wrap {
          flex: 1;
          display: flex;
          align-items: center;
          gap: 0.5rem;
          background: var(--bg-tertiary);
          border: 1px solid var(--border-color);
          border-radius: 10px;
          padding: 0 0.75rem;
        }
        .search-wrap input {
          border: none;
          background: transparent;
          width: 100%;
          padding: 0.55rem 0;
        }
        .modal-table-wrap {
          overflow: auto;
          flex: 1;
        }

        .w-100 { width: 100%; }
        @media (max-width: 1350px) {
          .coupons-grid { grid-template-columns: 1fr; gap: 1.5rem; }
          .kpi-grid { grid-template-columns: repeat(2, 1fr); }
        }
        @media (max-width: 700px) {
          .modal-stats-row { grid-template-columns: repeat(2, 1fr); }
          .modal-filter-row { flex-direction: column; align-items: stretch; }
          .kpi-grid { grid-template-columns: 1fr; }
          .admin-table { min-width: unset; }
          .admin-table td { white-space: normal; }
          .add-card, .table-card { padding: 0.85rem; }
          .action-buttons-group { justify-content: flex-start; flex-wrap: wrap; }
          .actions-cell { text-align: left !important; }
        }
      `}</style>
    </div>
  );
}
