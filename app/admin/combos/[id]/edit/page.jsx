'use client';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import ComboForm from '@/components/admin/ComboForm';

export default function AdminEditComboPage() {
  const { id } = useParams();
  const [combo, setCombo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        const res = await fetch(`/api/admin/combos/${id}`);
        const data = await res.json();
        if (data.success && data.combo) {
          setCombo(data.combo);
        } else {
          setError(data.message || 'Combo not found');
        }
      } catch (e) {
        setError('Failed to load combo');
      } finally {
        setLoading(false);
      }
    }
    if (id) load();
  }, [id]);

  if (loading) {
    return <div className="p-4 text-center">Loading combo details...</div>;
  }

  if (error || !combo) {
    return <div className="p-4 text-center text-danger">{error || 'Combo not found'}</div>;
  }

  return <ComboForm initialCombo={combo} isEdit={true} />;
}

