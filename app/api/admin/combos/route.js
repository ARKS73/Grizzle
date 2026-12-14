import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import Combo from '@/models/Combo';
import Product from '@/models/Product';
import { getAuthUser } from '@/lib/jwt';
import { isAdminUser } from '@/lib/adminAuth';
import { clearStoreCache } from '@/lib/storeCache';

export const dynamic = 'force-dynamic';

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');
}

// GET /api/admin/combos - List all combos for admin
export async function GET(request) {
  try {
    const authUser = getAuthUser(request);
    if (!isAdminUser(authUser)) {
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const search = (searchParams.get('search') || '').trim();
    const status = (searchParams.get('status') || '').trim();

    await connectDB();

    const query = {};
    if (status && status !== 'ALL') {
      query.status = status;
    }
    if (search) {
      const safe = search.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
      query.$or = [
        { name: { $regex: safe, $options: 'i' } },
        { slug: { $regex: safe, $options: 'i' } },
        { description: { $regex: safe, $options: 'i' } },
      ];
    }

    const combos = await Combo.find(query)
      .populate('items.productId', 'name price originalPrice images sizes colors stock sizeStock variantStock isActive sku')
      .sort({ createdAt: -1 })
      .lean();

    return NextResponse.json({ success: true, combos });
  } catch (error) {
    console.error('Admin GET combos error:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

// POST /api/admin/combos - Create a new combo
export async function POST(request) {
  try {
    const authUser = getAuthUser(request);
    if (!isAdminUser(authUser)) {
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 403 });
    }

    const body = await request.json();
    const {
      name,
      description,
      image,
      items,
      comboPrice,
      startDate,
      endDate,
      status,
    } = body;

    if (!name || !String(name).trim()) {
      return NextResponse.json({ success: false, message: 'Combo name is required' }, { status: 400 });
    }
    if (!description || !String(description).trim()) {
      return NextResponse.json({ success: false, message: 'Combo description is required' }, { status: 400 });
    }

    const parsedComboPrice = Number(comboPrice);
    if (!Number.isFinite(parsedComboPrice) || parsedComboPrice <= 0) {
      return NextResponse.json({ success: false, message: 'Combo price must be a positive number' }, { status: 400 });
    }

    if (!Array.isArray(items) || items.length < 2) {
      return NextResponse.json(
        { success: false, message: 'Please select at least 2 products for the combo' },
        { status: 400 }
      );
    }

    const seenIds = new Set();
    const normalizedItems = [];
    for (const item of items) {
      const pid = String(item.productId || '').trim();
      if (!mongoose.Types.ObjectId.isValid(pid)) {
        return NextResponse.json({ success: false, message: 'Invalid product ID in combo items' }, { status: 400 });
      }
      if (seenIds.has(pid)) {
        return NextResponse.json(
          { success: false, message: 'Duplicate products are not allowed inside a combo' },
          { status: 400 }
        );
      }
      seenIds.add(pid);

      const qty = parseInt(item.quantity || 1, 10);
      if (!Number.isFinite(qty) || qty < 1) {
        return NextResponse.json(
          { success: false, message: 'Each product quantity in a combo must be at least 1' },
          { status: 400 }
        );
      }

      normalizedItems.push({
        productId: pid,
        quantity: qty,
        allowSizeSelection: item.allowSizeSelection !== false,
        allowColorSelection: item.allowColorSelection !== false,
      });
    }

    if (startDate && endDate && new Date(startDate) > new Date(endDate)) {
      return NextResponse.json(
        { success: false, message: 'End date must be after start date' },
        { status: 400 }
      );
    }

    await connectDB();

    const dbProducts = await Product.find({
      _id: { $in: normalizedItems.map((i) => i.productId) },
    }).lean();

    if (dbProducts.length !== normalizedItems.length) {
      return NextResponse.json(
        { success: false, message: 'One or more selected products do not exist' },
        { status: 400 }
      );
    }

    const productMap = new Map(dbProducts.map((p) => [String(p._id), p]));
    const originalPrice = normalizedItems.reduce((sum, item) => {
      const prod = productMap.get(String(item.productId));
      return sum + (Number(prod?.price || 0) * item.quantity);
    }, 0);

    if (parsedComboPrice > originalPrice) {
      return NextResponse.json(
        {
          success: false,
          message: `Combo price (₹${parsedComboPrice}) cannot exceed the original combined price (₹${originalPrice})`,
        },
        { status: 400 }
      );
    }

    const baseSlug = slugify(name) || `combo-${Date.now()}`;
    let finalSlug = baseSlug;
    const existingSlug = await Combo.findOne({ slug: finalSlug }).lean();
    if (existingSlug) {
      finalSlug = `${baseSlug}-${Date.now().toString().slice(-4)}`;
    }

    const validStatuses = ['Draft', 'Active', 'Inactive', 'Archived'];
    const finalStatus = validStatuses.includes(status) ? status : 'Draft';

    const coverImage =
      (image && String(image).trim()) ||
      dbProducts[0]?.images?.[0] ||
      '';

    const created = await Combo.create({
      name: String(name).trim(),
      slug: finalSlug,
      description: String(description).trim(),
      image: coverImage,
      items: normalizedItems,
      originalPrice: Math.round(originalPrice * 100) / 100,
      comboPrice: Math.round(parsedComboPrice * 100) / 100,
      startDate: startDate ? new Date(startDate) : null,
      endDate: endDate ? new Date(endDate) : null,
      status: finalStatus,
    });

    const populated = await Combo.findById(created._id)
      .populate('items.productId', 'name price originalPrice images sizes colors stock sizeStock variantStock isActive sku')
      .lean();

    clearStoreCache();

    return NextResponse.json(
      { success: true, message: 'Combo created successfully!', combo: populated },
      { status: 201 }
    );
  } catch (error) {
    console.error('Admin POST combo error:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

