'use client';

import React from 'react';
import Link from 'next/link';
import { Layers, ArrowRight, Sparkles, Tag, CheckCircle2 } from 'lucide-react';
import { getOptimizedImageUrl } from '@/utils/imageOptimizer';

export default function ComboShowcaseSection({ combos = [], loading = false }) {
  if (!loading && (!combos || combos.length === 0)) {
    return null;
  }

  return (
    <section className="combo-showcase-section" id="combo-offers">
      <div className="container">
        <div className="combo-header">
          <div>
            <span className="combo-kicker">
              <Sparkles size={13} /> CURATED STREETWEAR BUNDLES
            </span>
            <h2 className="combo-heading">CUSTOMIZABLE COMBO OFFERS</h2>
            <p className="combo-subheading">
              Fixed multi-piece bundles at exclusive savings — choose your exact size &amp; colour for every item
            </p>
          </div>

          <Link href="/combos" className="combo-view-all-pill">
            VIEW ALL COMBOS <ArrowRight size={15} />
          </Link>
        </div>

        {loading ? (
          <div className="combo-showcase-grid">
            {[1, 2, 3].map((n) => (
              <div key={n} className="skeleton" style={{ height: '420px', borderRadius: '20px' }} />
            ))}
          </div>
        ) : (
          <div className={`combo-showcase-grid ${combos.length === 1 ? 'single-featured' : ''}`}>
            {combos.slice(0, 6).map((combo) => {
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
                <div key={combo._id} className="combo-showcase-card glass-panel">
                  <Link href={`/combos/${combo.slug}`} className="combo-media-wrap">
                    <img
                      src={getOptimizedImageUrl(coverImg, 800, 85)}
                      alt={combo.name}
                      className="combo-cover-img"
                    />
                    <div className="combo-media-overlay" />

                    {discountPct > 0 && (
                      <span className="combo-discount-ribbon">
                        <Tag size={12} /> {discountPct}% OFF BUNDLE
                      </span>
                    )}

                    <span className="combo-count-pill">
                      <Layers size={12} /> {combo.items?.length || 0} Pieces Included
                    </span>
                  </Link>

                  <div className="combo-card-content">
                    <Link href={`/combos/${combo.slug}`} className="combo-card-title">
                      {combo.name}
                    </Link>
                    <p className="combo-card-desc">{combo.description}</p>

                    {/* Included Products Mini Preview Strip */}
                    <div className="included-strip">
                      <span className="included-strip-label">
                        <CheckCircle2 size={12} color="#10b981" /> What&apos;s Inside (Customize Each Item):
                      </span>
                      <div className="included-thumbs-list">
                        {(combo.items || []).map((it, idx) => {
                          const prod = it.productId;
                          return (
                            <div key={idx} className="mini-prod-chip">
                              <img
                                src={getOptimizedImageUrl(prod?.images?.[0] || '/logo2.png', 160, 80)}
                                alt={prod?.name || 'Item'}
                              />
                              <span>
                                {it.quantity > 1 ? `${it.quantity}× ` : ''}
                                {prod?.name || 'Apparel'}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Price & CTA Footer */}
                    <div className="combo-card-footer">
                      <div className="combo-pricing-block">
                        <div className="price-main-line">
                          <span className="combo-sale-price">₹{combo.comboPrice?.toFixed(0)}</span>
                          {combo.originalPrice > combo.comboPrice && (
                            <span className="combo-orig-price">₹{combo.originalPrice?.toFixed(0)}</span>
                          )}
                        </div>
                        {savings > 0 && (
                          <span className="combo-save-chip">You Save ₹{savings.toFixed(0)}</span>
                        )}
                      </div>

                      <Link href={`/combos/${combo.slug}`} className="combo-cta-btn">
                        Customize &amp; Shop <ArrowRight size={16} />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <style jsx>{`
        .combo-showcase-section {
          padding: 4rem 0;
          background: var(--bg-secondary);
          border-top: 1px solid var(--border-color);
          border-bottom: 1px solid var(--border-color);
          position: relative;
        }

        .combo-header {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 1.5rem;
          flex-wrap: wrap;
          margin-bottom: 2.25rem;
        }

        .combo-kicker {
          display: inline-flex;
          align-items: center;
          gap: 0.4rem;
          padding: 0.32rem 0.85rem;
          border-radius: 9999px;
          background: var(--accent-light);
          color: var(--accent-primary);
          font-size: 0.72rem;
          font-weight: 800;
          letter-spacing: 0.08em;
          margin-bottom: 0.55rem;
        }

        .combo-heading {
          font-size: clamp(1.75rem, 3.8vw, 2.5rem);
          font-weight: 900;
          letter-spacing: -0.02em;
          margin: 0;
          text-transform: uppercase;
        }

        .combo-subheading {
          font-size: 0.88rem;
          font-weight: 600;
          color: var(--text-muted);
          margin: 0.35rem 0 0;
        }

        .combo-view-all-pill {
          display: inline-flex;
          align-items: center;
          gap: 0.45rem;
          padding: 0.65rem 1.35rem;
          border-radius: 9999px;
          background: linear-gradient(135deg, #0f172a, #1e293b);
          color: #ffffff;
          font-size: 0.8rem;
          font-weight: 800;
          letter-spacing: 0.04em;
          text-decoration: none;
          border: 1px solid rgba(255, 255, 255, 0.15);
          box-shadow: 0 6px 18px rgba(0, 0, 0, 0.22);
          transition: transform 0.2s ease, box-shadow 0.2s ease;
          white-space: nowrap;
        }
        [data-theme='dark'] .combo-view-all-pill {
          background: linear-gradient(135deg, #ef4444, #dc2626);
          box-shadow: 0 6px 20px rgba(239, 68, 68, 0.35);
        }
        .combo-view-all-pill:hover {
          transform: translateY(-2px);
        }

        .combo-showcase-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(330px, 1fr));
          gap: 1.75rem;
        }

        .combo-showcase-grid.single-featured {
          grid-template-columns: 1fr;
        }

        .combo-showcase-card {
          border-radius: 22px;
          overflow: hidden;
          display: flex;
          flex-direction: column;
          border: 1px solid var(--border-color);
          background: var(--bg-primary);
          transition: transform 0.28s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.28s ease;
        }
        .combo-showcase-card:hover {
          transform: translateY(-5px);
          border-color: var(--accent-primary);
          box-shadow: 0 20px 45px rgba(0, 0, 0, 0.22);
        }

        .combo-showcase-grid.single-featured .combo-showcase-card {
          display: grid;
          grid-template-columns: 440px 1fr;
          align-items: stretch;
        }

        .combo-media-wrap {
          position: relative;
          display: block;
          aspect-ratio: 4 / 3;
          overflow: hidden;
          background: var(--bg-tertiary);
        }
        .combo-showcase-grid.single-featured .combo-media-wrap {
          aspect-ratio: auto;
          min-height: 360px;
        }

        .combo-cover-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          transition: transform 0.45s ease;
        }
        .combo-showcase-card:hover .combo-cover-img {
          transform: scale(1.04);
        }

        .combo-media-overlay {
          position: absolute;
          inset: 0;
          background: linear-gradient(180deg, rgba(0, 0, 0, 0.05) 55%, rgba(0, 0, 0, 0.55) 100%);
          pointer-events: none;
        }

        .combo-discount-ribbon {
          position: absolute;
          top: 14px;
          left: 14px;
          background: linear-gradient(135deg, #ef4444, #dc2626);
          color: #ffffff;
          padding: 0.35rem 0.8rem;
          border-radius: 9999px;
          font-size: 0.72rem;
          font-weight: 800;
          letter-spacing: 0.04em;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          box-shadow: 0 6px 16px rgba(239, 68, 68, 0.45);
        }

        .combo-count-pill {
          position: absolute;
          bottom: 12px;
          left: 14px;
          background: rgba(15, 23, 42, 0.82);
          backdrop-filter: blur(8px);
          color: #ffffff;
          padding: 0.3rem 0.75rem;
          border-radius: 9999px;
          font-size: 0.72rem;
          font-weight: 700;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          border: 1px solid rgba(255, 255, 255, 0.2);
        }

        .combo-card-content {
          padding: 1.35rem;
          display: flex;
          flex-direction: column;
          flex: 1;
        }

        .combo-card-title {
          font-size: 1.25rem;
          font-weight: 900;
          color: var(--text-primary);
          text-decoration: none;
          line-height: 1.25;
        }
        .combo-card-title:hover {
          color: var(--accent-primary);
        }

        .combo-card-desc {
          font-size: 0.85rem;
          color: var(--text-muted);
          margin: 0.45rem 0 1rem;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }

        .included-strip {
          background: var(--bg-tertiary);
          border: 1px solid var(--border-color);
          border-radius: 14px;
          padding: 0.75rem;
          margin-bottom: 1.15rem;
        }

        .included-strip-label {
          display: flex;
          align-items: center;
          gap: 5px;
          font-size: 0.72rem;
          font-weight: 800;
          color: var(--text-muted);
          margin-bottom: 0.5rem;
          text-transform: uppercase;
          letter-spacing: 0.04em;
        }

        .included-thumbs-list {
          display: flex;
          flex-wrap: wrap;
          gap: 0.45rem;
        }

        .mini-prod-chip {
          display: inline-flex;
          align-items: center;
          gap: 0.4rem;
          background: var(--bg-secondary);
          border: 1px solid var(--border-color);
          border-radius: 8px;
          padding: 3px 8px 3px 4px;
          font-size: 0.74rem;
          font-weight: 700;
          max-width: 100%;
        }

        .mini-prod-chip img {
          width: 24px;
          height: 28px;
          object-fit: cover;
          border-radius: 5px;
          flex-shrink: 0;
        }

        .mini-prod-chip span {
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          max-width: 150px;
        }

        .combo-card-footer {
          margin-top: auto;
          padding-top: 0.85rem;
          border-top: 1px solid var(--border-color);
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.75rem;
          flex-wrap: wrap;
        }

        .price-main-line {
          display: flex;
          align-items: baseline;
          gap: 0.5rem;
        }

        .combo-sale-price {
          font-size: 1.5rem;
          font-weight: 900;
          color: var(--text-primary);
        }

        .combo-orig-price {
          font-size: 0.95rem;
          color: var(--text-muted);
          text-decoration: line-through;
        }

        .combo-save-chip {
          display: inline-block;
          margin-top: 2px;
          font-size: 0.72rem;
          font-weight: 800;
          color: #10b981;
        }

        .combo-cta-btn {
          display: inline-flex;
          align-items: center;
          gap: 0.45rem;
          padding: 0.65rem 1.15rem;
          border-radius: 12px;
          background: linear-gradient(135deg, #ef4444, #dc2626);
          color: #ffffff;
          font-size: 0.82rem;
          font-weight: 800;
          text-decoration: none;
          box-shadow: 0 8px 18px rgba(239, 68, 68, 0.3);
          transition: transform 0.2s ease, box-shadow 0.2s ease;
          white-space: nowrap;
        }
        .combo-cta-btn:hover {
          transform: translateY(-2px);
          box-shadow: 0 12px 24px rgba(239, 68, 68, 0.42);
        }

        @media (max-width: 900px) {
          .combo-showcase-grid.single-featured {
            grid-template-columns: 1fr;
          }
          .combo-showcase-grid.single-featured .combo-media-wrap {
            min-height: 240px;
            aspect-ratio: 4 / 3;
          }
        }

        @media (max-width: 640px) {
          .combo-showcase-section {
            padding: 2.5rem 0;
          }
          .combo-showcase-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </section>
  );
}
