import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import Combo from '@/models/Combo';
import Product from '@/models/Product';
import { isComboWithinPromotionWindow, isProductActive } from '@/utils/comboHelper';

export const dynamic = 'force-dynamic';

// GET /api/combos/[slug] - Customer combo detail by slug or _id
export async function GET(request, { params }) {
  try {
    const { slug } = params;
    await connectDB();

    let combo = await Combo.findOne({ slug: String(slug).toLowerCase() })
      .populate('items.productId', 'name slug description price originalPrice images sizes colors stock sizeStock variantStock isActive sku fabricFit')
      .lean();

    if (!combo && mongoose.Types.ObjectId.isValid(slug)) {
      combo = await Combo.findById(slug)
        .populate('items.productId', 'name slug description price originalPrice images sizes colors stock sizeStock variantStock isActive sku fabricFit')
        .lean();
    }

    if (!combo) {
      return NextResponse.json({ success: false, message: 'Combo offer not found' }, { status: 404 });
    }

    const now = new Date();
    if (!isComboWithinPromotionWindow(combo, now)) {
      return NextResponse.json(
        { success: false, message: 'This combo offer is currently inactive or has expired' },
        { status: 404 }
      );
    }

    const hasInactiveProduct = (combo.items || []).some((it) => !isProductActive(it.productId));
    if (hasInactiveProduct) {
      return NextResponse.json(
        { success: false, message: 'One or more products in this combo are currently unavailable' },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, combo });
  } catch (error) {
    console.error('GET /api/combos/[slug] error:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

