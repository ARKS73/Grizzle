'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Layers, ArrowRight, Sparkles, Tag, PackageCheck } from 'lucide-react';
import { getOptimizedImageUrl } from '@/utils/imageOptimizer';

export default function CombosListingPage() {
  const [combos, setCombos] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchCombos() {
      try {
        setLoading(true);
        const res = await fetch('/api/combos');
        const data = await res.json();
        if (data.success) {
          setCombos(data.combos || []);
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    }
    fetchCombos();
  }, []);

  return (
    <div className="container combos-page-wrapper">
      <div className="combos-hero-banner glass-panel mb-5">
        <div className="hero-badge">
          <Sparkles size={14} /> CURATED STREETWEAR BUNDLES
        </div>
        <h1 className="hero-title">Customizable Combo Offers</h1>
        <p className="hero-sub">
          Pick a curated outfit bundle at exclusive combo pricing and customize the exact size &amp; colour of every item inside.
        </p>
      </div>

      {loading ? (
        <div className="combos-grid">
          {[1, 2, 3].map((n) => (
            <div key={n} className="skeleton" style={{ height: '420px', borderRadius: '20px' }} />
          ))}
        </div>
      ) : combos.length === 0 ? (
        <div className="empty-state glass-panel text-center">
          <Layers size={52} className="text-muted mb-3" />
          <h2>No Active Combo Offers Right Now</h2>
          <p className="text-muted">Check back soon for fresh multi-item streetwear bundles or explore our full catalog.</p>
          <Link href="/products" className="btn btn-primary mt-3">
            Browse All Products <ArrowRight size={16} />
          </Link>
        </div>
      ) : (
        <div className="combos-grid">
          {combos.map((combo) => {
            const coverImg =
              combo.image ||
              combo.items?.[0]?.productId?.images?.[0] ||
              '/logo2.png';
            const savings = Math.max(0, (combo.originalPrice || 0) - (combo.comboPrice || 0));
            const discountPct =
              combo.originalPrice > 0
                ? Math.round((savings / combo.originalPrice) * 100)
                : 0;

            return (
              <div key={combo._id} className="combo-card glass-panel">
                <Link href={`/combos/${combo.slug}`} className="combo-media">
                  <img
                    src={getOptimizedImageUrl(coverImg, 700, 85)}
                    alt={combo.name}
                    className="combo-img"
                  />
                  {discountPct > 0 && (
                    <span className="discount-badge">
                      <Tag size={12} /> {discountPct}% OFF BUNDLE
                    </span>
                  )}
                </Link>

                <div className="combo-body">
                  <Link href={`/combos/${combo.slug}`} className="combo-title">
                    {combo.name}
                  </Link>
                  <p className="combo-desc">{combo.description}</p>

                  <div className="included-box">
                    <span className="included-label">
                      <PackageCheck size={13} /> Included ({combo.items?.length || 0} items):
                    </span>
                    <div className="included-pills">
                      {(combo.items || []).map((it, i) => (
                        <span key={i} className="inc-pill">
                          {it.quantity}x {it.productId?.name}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="price-row">
                    <div>
                      <span className="combo-price">₹{combo.comboPrice?.toFixed(0)}</span>
                      {combo.originalPrice > combo.comboPrice && (
                        <span className="orig-price">₹{combo.originalPrice?.toFixed(0)}</span>
                      )}
                    </div>
                    {savings > 0 && (
                      <span className="save-pill">Save ₹{savings.toFixed(0)}</span>
                    )}
                  </div>

                  <Link href={`/combos/${combo.slug}`} className="btn btn-primary w-100 mt-3 view-combo-btn">
                    View Combo &amp; Choose Sizes <ArrowRight size={16} />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <style jsx>{`
        .combos-page-wrapper {
          padding-top: 2rem;
          padding-bottom: 4rem;
        }
        .combos-hero-banner {
          padding: 2.25rem 2rem;
          border-radius: 22px;
          text-align: center;
          margin-bottom: 2.5rem;
        }
        .hero-badge {
          display: inline-flex;
          align-items: center;
          gap: 0.4rem;
          padding: 0.35rem 0.9rem;
          border-radius: 99px;
          background: var(--accent-light);
          color: var(--accent-primary);
          font-size: 0.75rem;
          font-weight: 800;
          letter-spacing: 0.06em;
        }
        .hero-title {
          font-size: clamp(1.7rem, 4vw, 2.6rem);
          font-weight: 900;
          margin: 0.75rem 0 0.5rem;
        }
        .hero-sub {
          max-width: 620px;
          margin: 0 auto;
          color: var(--text-muted);
          font-size: 0.95rem;
        }
        .combos-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
          gap: 1.5rem;
        }
        .combo-card {
          border-radius: 20px;
          overflow: hidden;
          display: flex;
          flex-direction: column;
          transition: transform 0.2s ease, box-shadow 0.2s ease;
        }
        .combo-card:hover {
          transform: translateY(-4px);
        }
        .combo-media {
          position: relative;
          display: block;
          aspect-ratio: 4 / 3;
          overflow: hidden;
          background: var(--bg-tertiary);
        }
        .combo-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        .discount-badge {
          position: absolute;
          top: 12px;
          left: 12px;
          background: var(--accent-primary);
          color: #fff;
          padding: 0.35rem 0.75rem;
          border-radius: 99px;
          font-size: 0.72rem;
          font-weight: 800;
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }
        .combo-body {
          padding: 1.25rem;
          display: flex;
          flex-direction: column;
          flex: 1;
        }
        .combo-title {
          font-size: 1.2rem;
          font-weight: 800;
          color: var(--text-primary);
          text-decoration: none;
        }
        .combo-desc {
          font-size: 0.84rem;
          color: var(--text-muted);
          margin: 0.45rem 0 0.85rem;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
        .included-box {
          background: var(--bg-tertiary);
          border: 1px solid var(--border-color);
          border-radius: 12px;
          padding: 0.65rem 0.75rem;
          margin-bottom: 1rem;
        }
        .included-label {
          display: flex;
          align-items: center;
          gap: 4px;
          font-size: 0.73rem;
          font-weight: 700;
          color: var(--text-muted);
          margin-bottom: 0.4rem;
        }
        .included-pills {
          display: flex;
          flex-wrap: wrap;
          gap: 0.35rem;
        }
        .inc-pill {
          font-size: 0.73rem;
          font-weight: 700;
          background: var(--bg-secondary);
          border: 1px solid var(--border-color);
          padding: 2px 8px;
          border-radius: 6px;
        }
        .price-row {
          margin-top: auto;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.5rem;
        }
        .combo-price {
          font-size: 1.45rem;
          font-weight: 900;
          color: var(--text-primary);
        }
        .orig-price {
          margin-left: 0.5rem;
          font-size: 0.95rem;
          color: var(--text-muted);
          text-decoration: line-through;
        }
        .save-pill {
          background: rgba(16, 185, 129, 0.14);
          color: #10b981;
          border: 1px solid rgba(16, 185, 129, 0.3);
          padding: 0.25rem 0.65rem;
          border-radius: 99px;
          font-size: 0.75rem;
          font-weight: 800;
        }
        .empty-state {
          padding: 4rem 2rem;
          border-radius: 20px;
        }
        .view-combo-btn {
          margin-top: 1rem;
        }
        .w-100 { width: 100%; }
      `}</style>
    </div>
  );
}

