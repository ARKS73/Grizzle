import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import User from '@/models/User';
import Product from '@/models/Product';
import Combo from '@/models/Combo';
import { getAuthUser } from '@/lib/jwt';

export const dynamic = 'force-dynamic';

export function formatComboCartItems(rawComboCart = []) {
  return (rawComboCart || [])
    .filter((entry) => entry.combo && entry.combo._id)
    .map((entry) => ({
      _id: String(entry._id),
      combo: entry.combo,
      quantity: entry.quantity || 1,
      selectionSignature: entry.selectionSignature,
      selections: (entry.selections || []).map((sel) => ({
        productId: String(sel.productId?._id || sel.productId || ''),
        product: typeof sel.productId === 'object' ? sel.productId : null,
        quantity: sel.quantity || 1,
        selectedSize: sel.selectedSize || '',
        selectedColor: sel.selectedColor || '',
        variantId: sel.variantId || '',
      })),
    }));
}

async function fetchPopulatedUserCart(userId) {
  return User.findById(userId)
    .populate('cart.product')
    .populate('comboCart.combo')
    .populate('comboCart.selections.productId');
}

// GET /api/cart - Fetch logged-in user's cart (regular products + combo bundles)
export async function GET(request) {
  try {
    const authPayload = getAuthUser(request);
    const userId = authPayload ? (authPayload.userId || authPayload._id || authPayload.id) : null;

    if (!userId) {
      return NextResponse.json(
        { success: false, message: 'Unauthenticated', cartItems: [], comboCartItems: [] },
        { status: 200 }
      );
    }

    await connectDB();
    const user = await fetchPopulatedUserCart(userId);

    if (!user) {
      return NextResponse.json(
        { success: false, message: 'User not found', cartItems: [], comboCartItems: [] },
        { status: 404 }
      );
    }

    const validCartItems = (user.cart || [])
      .filter((item) => item.product && item.product._id)
      .map((item) => ({
        product: item.product,
        size: item.size || 'M',
        color: item.color || 'Default',
        quantity: item.quantity || 1,
      }));

    const comboCartItems = formatComboCartItems(user.comboCart || []);

    return NextResponse.json({
      success: true,
      cartItems: validCartItems,
      comboCartItems,
    });
  } catch (error) {
    console.error('Fetch Cart API Error:', error);
    return NextResponse.json(
      { success: false, message: error.message, cartItems: [], comboCartItems: [] },
      { status: 500 }
    );
  }
}

// POST /api/cart - Sync current cart items to MongoDB for logged-in user
export async function POST(request) {
  try {
    const authPayload = getAuthUser(request);
    const userId = authPayload ? (authPayload.userId || authPayload._id || authPayload.id) : null;

    if (!userId) {
      return NextResponse.json(
        { success: false, message: 'Unauthenticated' },
        { status: 401 }
      );
    }

    const { cartItems, clearCombos } = await request.json();

    if (!Array.isArray(cartItems)) {
      return NextResponse.json(
        { success: false, message: 'cartItems must be an array' },
        { status: 400 }
      );
    }

    await connectDB();
    const user = await User.findById(userId);

    if (!user) {
      return NextResponse.json(
        { success: false, message: 'User not found' },
        { status: 404 }
      );
    }

    const mappedCart = cartItems
      .filter((item) => item.product && (item.product._id || item.product))
      .map((item) => ({
        product: item.product._id || item.product,
        size: item.size || 'M',
        color: item.color || 'Default',
        quantity: Math.max(1, parseInt(item.quantity || 1, 10)),
      }));

    user.cart = mappedCart;
    if (clearCombos === true) {
      user.comboCart = [];
    }
    await user.save();

    return NextResponse.json({
      success: true,
      message: 'Cart synced successfully',
    });
  } catch (error) {
    console.error('Sync Cart API Error:', error);
    return NextResponse.json(
      { success: false, message: error.message },
      { status: 500 }
    );
  }
}
