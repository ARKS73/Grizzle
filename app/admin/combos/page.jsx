'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Layers,
  Plus,
  Search,
  Edit,
  Power,
  Archive,
  Trash2,
  CheckCircle2,
  XCircle,
  Clock,
  ExternalLink,
} from 'lucide-react';
import { useToast } from '@/components/ui/Toast';

export default function AdminCombosPage() {
  const { addToast } = useToast();
  const [combos, setCombos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const fetchCombos = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter !== 'ALL') params.set('status', statusFilter);

      const res = await fetch(`/api/admin/combos?${params.toString()}`);
      const data = await res.json();
      if (data.success) {
        setCombos(data.combos || []);
      }
    } catch (e) {
      console.error(e);
      addToast('Failed to load combos', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCombos();
  }, [search, statusFilter]);

  const handleStatusChange = async (combo, nextStatus) => {
    try {
      const res = await fetch(`/api/admin/combos/${combo._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (data.success) {
        addToast(data.message || `Combo marked as ${nextStatus}`, 'success');
        fetchCombos();
      } else {
        addToast(data.message || 'Error updating status', 'error');
      }
    } catch (e) {
      addToast('Network error updating combo status', 'error');
    }
  };

  const handleArchive = async (combo) => {
    if (!confirm(`Archive combo "${combo.name}"? Customers will no longer see it.`)) return;
    try {
      const res = await fetch(`/api/admin/combos/${combo._id}?archive=true`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        addToast('Combo archived', 'info');
        fetchCombos();
      } else {
        addToast(data.message || 'Failed to archive combo', 'error');
      }
    } catch (e) {
      addToast('Error archiving combo', 'error');
    }
  };

  const handleDelete = async (combo) => {
    if (!confirm(`Permanently delete combo "${combo.name}"? This cannot be undone.`)) return;
    try {
      const res = await fetch(`/api/admin/combos/${combo._id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        addToast('Combo deleted permanently', 'info');
        fetchCombos();
      } else {
        addToast(data.message || 'Failed to delete combo', 'error');
      }
    } catch (e) {
      addToast('Error deleting combo', 'error');
    }
  };

  const renderStatusBadge = (status) => {
    switch (status) {
      case 'Active':
        return <span className="badge badge-success"><CheckCircle2 size={12} /> Active</span>;
      case 'Draft':
        return <span className="badge badge-warning"><Clock size={12} /> Draft</span>;
      case 'Inactive':
        return <span className="badge badge-danger"><XCircle size={12} /> Inactive</span>;
      case 'Archived':
        return <span className="badge badge-secondary"><Archive size={12} /> Archived</span>;
      default:
        return <span className="badge badge-secondary">{status}</span>;
    }
  };

  return (
    <div className="admin-combos-wrapper">
      <div className="page-header mb-4">
        <div>
          <h1 className="m-0 d-flex align-items-center gap-2">
            <Layers size={24} color="var(--accent-primary)" /> Combo Management
          </h1>
          <p className="subtext mt-1">
            Create customizable product bundles with fixed products, bundle pricing, and independent size/colour selection.
          </p>
        </div>
        <Link href="/admin/combos/create" className="btn btn-primary">
          <Plus size={18} /> Create New Combo
        </Link>
      </div>

      {/* Filters Toolbar */}
      <div className="toolbar glass-panel mb-4">
        <div className="search-wrap">
          <Search size={16} />
          <input
            type="text"
            placeholder="Search combos by name, slug, or description..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="form-input"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="form-select status-filter"
        >
          <option value="ALL">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Draft">Draft</option>
          <option value="Inactive">Inactive</option>
          <option value="Archived">Archived</option>
        </select>
      </div>

      {/* Combos Table */}
      <div className="table-card glass-panel">
        <div className="table-responsive">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Combo</th>
                <th>Included Products</th>
                <th>Original Price</th>
                <th>Combo Price</th>
                <th>Status</th>
                <th style={{ textAlign: 'right', minWidth: '240px' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="text-center p-4">Loading combos...</td></tr>
              ) : combos.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center p-4 text-muted">
                    No combos found. Click &ldquo;Create New Combo&rdquo; to launch your first bundle offer.
                  </td>
                </tr>
              ) : (
                combos.map((combo) => {
                  const discountPct =
                    combo.originalPrice > 0
                      ? Math.round(((combo.originalPrice - combo.comboPrice) / combo.originalPrice) * 100)
                      : 0;
                  return (
                    <tr key={combo._id}>
                      <td>
                        <div className="combo-cell">
                          <img src={combo.image || combo.items?.[0]?.productId?.images?.[0] || '/logo2.png'} alt={combo.name} />
                          <div>
                            <strong>{combo.name}</strong>
                            <span className="subtext d-block">/{combo.slug}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="included-list">
                          {(combo.items || []).map((it, idx) => (
                            <span key={idx} className="prod-chip">
                              {it.quantity}x {it.productId?.name || 'Product'}
                              {it.productId?.isActive === false ? ' (Inactive)' : ''}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td>
                        <span style={{ textDecoration: 'line-through', color: 'var(--text-muted)' }}>
                          ₹{combo.originalPrice?.toFixed(0)}
                        </span>
                      </td>
                      <td>
                        <strong style={{ color: '#10b981', fontSize: '1rem' }}>₹{combo.comboPrice?.toFixed(0)}</strong>
                        <span className="subtext d-block">{discountPct}% OFF</span>
                      </td>
                      <td>{renderStatusBadge(combo.status)}</td>
                      <td style={{ textAlign: 'right' }}>
                        <div className="action-group">
                          {combo.status === 'Active' && (
                            <Link
                              href={`/combos/${combo.slug}`}
                              target="_blank"
                              className="btn btn-secondary btn-sm"
                              title="View on Storefront"
                            >
                              <ExternalLink size={13} />
                            </Link>
                          )}
                          <Link href={`/admin/combos/${combo._id}/edit`} className="btn btn-secondary btn-sm" title="Edit Combo">
                            <Edit size={13} /> Edit
                          </Link>
                          {combo.status === 'Active' ? (
                            <button
                              onClick={() => handleStatusChange(combo, 'Inactive')}
                              className="btn btn-secondary btn-sm"
                              title="Deactivate"
                            >
                              <Power size={13} /> Off
                            </button>
                          ) : (
                            <button
                              onClick={() => handleStatusChange(combo, 'Active')}
                              className="btn btn-primary btn-sm"
                              title="Activate"
                            >
                              <Power size={13} /> On
                            </button>
                          )}
                          {combo.status !== 'Archived' && (
                            <button
                              onClick={() => handleArchive(combo)}
                              className="btn btn-secondary btn-sm"
                              title="Archive Combo"
                            >
                              <Archive size={13} />
                            </button>
                          )}
                          <button
                            onClick={() => handleDelete(combo)}
                            className="btn btn-danger btn-sm"
                            title="Delete Permanently"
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
      </div>

      <style jsx>{`
        .page-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; flex-wrap: wrap; margin-bottom: 1.5rem; }
        .subtext { font-size: 0.8rem; color: var(--text-muted); margin: 0; }
        .toolbar { display: flex; gap: 1rem; padding: 1rem; border-radius: var(--radius-lg); align-items: center; flex-wrap: wrap; margin-bottom: 1.5rem; }
        .search-wrap { flex: 1; min-width: 220px; display: flex; align-items: center; gap: 0.5rem; background: var(--bg-tertiary); border: 1px solid var(--border-color); border-radius: 10px; padding: 0 0.75rem; }
        .search-wrap input { border: none; background: transparent; width: 100%; }
        .status-filter { width: 180px; }
        .table-card { padding: 1.25rem; border-radius: var(--radius-lg); }
        .table-responsive { overflow-x: auto; }
        .admin-table { width: 100%; border-collapse: collapse; min-width: 820px; }
        .admin-table th, .admin-table td { padding: 0.85rem 0.65rem; border-bottom: 1px solid var(--border-color); font-size: 0.85rem; vertical-align: middle; text-align: left; }
        .combo-cell { display: flex; align-items: center; gap: 0.75rem; }
        .combo-cell img { width: 48px; height: 56px; object-fit: cover; border-radius: 8px; }
        .included-list { display: flex; flex-wrap: wrap; gap: 0.35rem; max-width: 300px; }
        .prod-chip { font-size: 0.72rem; background: var(--bg-tertiary); border: 1px solid var(--border-color); padding: 2px 7px; border-radius: 6px; font-weight: 600; }
        .action-group { display: inline-flex; gap: 0.35rem; align-items: center; justify-content: flex-end; }
      `}</style>
    </div>
  );
}

