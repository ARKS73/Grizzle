import { NextResponse } from 'next/server';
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

// PUT /api/cart/combo/[id] - Update combo quantity or variant selections in cart
export async function PUT(request, { params }) {
  try {
    const authPayload = getAuthUser(request);
    const userId = authPayload ? (authPayload.userId || authPayload._id || authPayload.id) : null;

    if (!userId) {
      return NextResponse.json({ success: false, message: 'Unauthenticated' }, { status: 401 });
    }

    const { id } = params;
    const { quantity, selections } = await request.json();

    await connectDB();
    const user = await User.findById(userId);
    if (!user) {
      return NextResponse.json({ success: false, message: 'User not found' }, { status: 404 });
    }

    const entryIndex = (user.comboCart || []).findIndex((c) => String(c._id) === String(id));
    if (entryIndex === -1) {
      return NextResponse.json({ success: false, message: 'Combo cart item not found' }, { status: 404 });
    }

    const existingEntry = user.comboCart[entryIndex];
    const nextQty = quantity !== undefined ? parseInt(quantity, 10) : existingEntry.quantity;

    if (!Number.isFinite(nextQty) || nextQty <= 0) {
      user.comboCart.splice(entryIndex, 1);
      await user.save();
      const updatedUser = await User.findById(userId)
        .populate('comboCart.combo')
        .populate('comboCart.selections.productId');
      return NextResponse.json({
        success: true,
        message: 'Combo removed from cart',
        comboCartItems: formatComboCartItems(updatedUser?.comboCart || []),
      });
    }

    const combo = await Combo.findById(existingEntry.combo).populate('items.productId').lean();
    if (!combo || !isComboWithinPromotionWindow(combo)) {
      return NextResponse.json(
        { success: false, message: 'This combo offer is no longer active or has expired' },
        { status: 400 }
      );
    }

    const incomingSelections = Array.isArray(selections) && selections.length > 0
      ? selections
      : existingEntry.selections;

    const selectionMap = new Map(
      incomingSelections.map((s) => [String(s.productId?._id || s.productId || ''), s])
    );

    const resolvedSelections = [];
    for (const comboItem of combo.items) {
      const prod = comboItem.productId;
      const pid = String(prod?._id || comboItem.productId || '');
      const sel = selectionMap.get(pid);
      if (!sel) {
        return NextResponse.json(
          { success: false, message: `Missing variant selection for "${prod?.name || 'product'}"` },
          { status: 400 }
        );
      }

      const check = resolveProductVariant(prod, sel.selectedSize, sel.selectedColor, comboItem);
      if (!check.valid) {
        return NextResponse.json({ success: false, message: check.error }, { status: 400 });
      }

      const neededUnits = nextQty * (comboItem.quantity || 1);
      if (neededUnits > check.availableStock) {
        return NextResponse.json(
          {
            success: false,
            message: `Only ${check.availableStock} unit(s) available for "${prod.name}" (${[check.selectedSize, check.selectedColor].filter(Boolean).join(' / ') || 'Standard'}). Needed ${neededUnits} for ${nextQty} combo(s).`,
          },
          { status: 400 }
        );
      }

      resolvedSelections.push({
        productId: prod._id,
        quantity: comboItem.quantity || 1,
        selectedSize: check.selectedSize,
        selectedColor: check.selectedColor,
        variantId: check.variantId,
      });
    }

    const newSignature = buildComboSelectionSignature(combo._id, resolvedSelections);

    // Check if edited selections match another existing entry in comboCart
    const duplicateIndex = user.comboCart.findIndex(
      (c, idx) => idx !== entryIndex && c.selectionSignature === newSignature
    );

    if (duplicateIndex > -1) {
      user.comboCart[duplicateIndex].quantity += nextQty;
      user.comboCart.splice(entryIndex, 1);
    } else {
      user.comboCart[entryIndex].quantity = nextQty;
      user.comboCart[entryIndex].selectionSignature = newSignature;
      user.comboCart[entryIndex].selections = resolvedSelections;
    }

    await user.save();

    const populatedUser = await User.findById(userId)
      .populate('comboCart.combo')
      .populate('comboCart.selections.productId');

    return NextResponse.json({
      success: true,
      message: 'Combo cart updated',
      comboCartItems: formatComboCartItems(populatedUser?.comboCart || []),
    });
  } catch (error) {
    console.error('PUT /api/cart/combo/[id] error:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

// DELETE /api/cart/combo/[id] - Remove entire combo parent item from cart
export async function DELETE(request, { params }) {
  try {
    const authPayload = getAuthUser(request);
    const userId = authPayload ? (authPayload.userId || authPayload._id || authPayload.id) : null;

    if (!userId) {
      return NextResponse.json({ success: false, message: 'Unauthenticated' }, { status: 401 });
    }

    const { id } = params;
    await connectDB();

    const user = await User.findById(userId);
    if (!user) {
      return NextResponse.json({ success: false, message: 'User not found' }, { status: 404 });
    }

    user.comboCart = (user.comboCart || []).filter((c) => String(c._id) !== String(id));
    await user.save();

    const populatedUser = await User.findById(userId)
      .populate('comboCart.combo')
      .populate('comboCart.selections.productId');

    return NextResponse.json({
      success: true,
      message: 'Combo removed from cart',
      comboCartItems: formatComboCartItems(populatedUser?.comboCart || []),
    });
  } catch (error) {
    console.error('DELETE /api/cart/combo/[id] error:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

