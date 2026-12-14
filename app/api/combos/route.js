import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Combo from '@/models/Combo';
import Product from '@/models/Product';
import { isComboWithinPromotionWindow, isProductActive } from '@/utils/comboHelper';

export const dynamic = 'force-dynamic';

// GET /api/combos - Customer active combos listing
export async function GET() {
  try {
    await connectDB();
    const now = new Date();

    const combos = await Combo.find({
      status: 'Active',
      $and: [
        { $or: [{ startDate: null }, { startDate: { $lte: now } }] },
        { $or: [{ endDate: null }, { endDate: { $gte: now } }] },
      ],
    })
      .populate('items.productId', 'name slug price originalPrice images sizes colors stock sizeStock variantStock isActive sku')
      .sort({ createdAt: -1 })
      .lean();

    // Only expose combos where all included products still exist and are active
    const activeCombos = combos.filter((combo) => {
      if (!isComboWithinPromotionWindow(combo, now)) return false;
      if (!Array.isArray(combo.items) || combo.items.length < 2) return false;
      return combo.items.every((it) => isProductActive(it.productId));
    });

    return NextResponse.json({ success: true, combos: activeCombos });
  } catch (error) {
    console.error('GET /api/combos error:', error);
    return NextResponse.json({ success: false, message: error.message, combos: [] }, { status: 500 });
  }
}

