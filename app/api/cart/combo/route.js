import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import User from '@/models/User';
import Combo from '@/models/Combo';
import Product from '@/models/Product';
import { getAuthUser } from '@/lib/jwt';
import {
  isComboWithinPromotionWindow,
  resolveProductVariant,
  buildComboSelectionSignature,
} from '@/utils/comboHelper';
import { formatComboCartItems } from '@/app/api/cart/route';

export const dynamic = 'force-dynamic';

// POST /api/cart/combo - Add a configured combo bundle to logged-in user's cart
export async function POST(request) {
  try {
    const authPayload = getAuthUser(request);
    const userId = authPayload ? (authPayload.userId || authPayload._id || authPayload.id) : null;

    if (!userId) {
      return NextResponse.json(
        { success: false, message: 'Please login to add combo offers to your cart' },
        { status: 401 }
      );
    }

    const { comboId, quantity = 1, selections = [] } = await request.json();

    if (!comboId || !mongoose.Types.ObjectId.isValid(comboId)) {
      return NextResponse.json({ success: false, message: 'Valid comboId is required' }, { status: 400 });
    }

    const requestedQty = parseInt(quantity, 10);
    if (!Number.isFinite(requestedQty) || requestedQty < 1) {
      return NextResponse.json({ success: false, message: 'Combo quantity must be at least 1' }, { status: 400 });
    }

    await connectDB();

    const [combo, user] = await Promise.all([
      Combo.findById(comboId).populate('items.productId').lean(),
      User.findById(userId),
    ]);

    if (!user) {
      return NextResponse.json({ success: false, message: 'User not found' }, { status: 404 });
    }
    if (!combo || !isComboWithinPromotionWindow(combo)) {
      return NextResponse.json(
        { success: false, message: 'This combo offer is no longer active or has expired' },
        { status: 400 }
      );
    }

    if (!Array.isArray(selections) || selections.length !== combo.items.length) {
      return NextResponse.json(
        { success: false, message: 'Please complete selections for every product in this combo' },
        { status: 400 }
      );
    }

    const selectionMap = new Map(
      selections.map((s) => [String(s.productId || ''), s])
    );

    const resolvedSelections = [];
    for (const comboItem of combo.items) {
      const prod = comboItem.productId;
      const pid = String(prod?._id || comboItem.productId || '');
      const userSel = selectionMap.get(pid);

      if (!userSel) {
        return NextResponse.json(
          { success: false, message: `Missing variant selection for "${prod?.name || 'product'}"` },
          { status: 400 }
        );
      }

      const check = resolveProductVariant(
        prod,
        userSel.selectedSize,
        userSel.selectedColor,
        comboItem
      );

      if (!check.valid) {
        return NextResponse.json({ success: false, message: check.error }, { status: 400 });
      }

      resolvedSelections.push({
        productId: prod._id,
        quantity: comboItem.quantity || 1,
        selectedSize: check.selectedSize,
        selectedColor: check.selectedColor,
        variantId: check.variantId,
        availableStock: check.availableStock,
        productName: prod.name,
      });
    }

    const signature = buildComboSelectionSignature(combo._id, resolvedSelections);
    const existingIndex = (user.comboCart || []).findIndex(
      (entry) => entry.selectionSignature === signature
    );

    const currentQtyForSignature = existingIndex > -1 ? (user.comboCart[existingIndex].quantity || 0) : 0;
    const nextComboQty = currentQtyForSignature + requestedQty;

    // Verify stock for every included variant considering the combo item's multiplier
    for (const sel of resolvedSelections) {
      const neededUnits = nextComboQty * sel.quantity;
      if (neededUnits > sel.availableStock) {
        return NextResponse.json(
          {
            success: false,
            message: `Insufficient stock for "${sel.productName}" (${[sel.selectedSize, sel.selectedColor].filter(Boolean).join(' / ') || 'Standard'}). Available: ${sel.availableStock}, required: ${neededUnits}.`,
          },
          { status: 400 }
        );
      }
    }

    const cleanSelectionsForDb = resolvedSelections.map(({ productId, quantity: q, selectedSize, selectedColor, variantId }) => ({
      productId,
      quantity: q,
      selectedSize,
      selectedColor,
      variantId,
    }));

    if (existingIndex > -1) {
      user.comboCart[existingIndex].quantity = nextComboQty;
    } else {
      user.comboCart.push({
        combo: combo._id,
        quantity: requestedQty,
        selectionSignature: signature,
        selections: cleanSelectionsForDb,
      });
    }

    await user.save();

    const populatedUser = await User.findById(userId)
      .populate('comboCart.combo')
      .populate('comboCart.selections.productId');

    return NextResponse.json({
      success: true,
      message: `Added "${combo.name}" combo to your cart`,
      comboCartItems: formatComboCartItems(populatedUser?.comboCart || []),
    });
  } catch (error) {
    console.error('POST /api/cart/combo error:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

