import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import Combo from '@/models/Combo';
import Product from '@/models/Product';
import { getAuthUser } from '@/lib/jwt';
import { isAdminUser } from '@/lib/adminAuth';
import { clearStoreCache } from '@/lib/storeCache';

export const dynamic = 'force-dynamic';

// GET /api/admin/combos/[id]
export async function GET(request, { params }) {
  try {
    const authUser = getAuthUser(request);
    if (!isAdminUser(authUser)) {
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 403 });
    }

    const { id } = params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ success: false, message: 'Invalid combo ID' }, { status: 400 });
    }

    await connectDB();
    const combo = await Combo.findById(id)
      .populate('items.productId', 'name price originalPrice images sizes colors stock sizeStock variantStock isActive sku')
      .lean();

    if (!combo) {
      return NextResponse.json({ success: false, message: 'Combo not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, combo });
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

// PUT /api/admin/combos/[id] - Update combo or toggle status/archive
export async function PUT(request, { params }) {
  try {
    const authUser = getAuthUser(request);
    if (!isAdminUser(authUser)) {
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 403 });
    }

    const { id } = params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ success: false, message: 'Invalid combo ID' }, { status: 400 });
    }

    const body = await request.json();
    await connectDB();

    const existing = await Combo.findById(id);
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Combo not found' }, { status: 404 });
    }

    // Status-only update (e.g. Activate / Deactivate / Archive)
    const validStatuses = ['Draft', 'Active', 'Inactive', 'Archived'];
    if (Object.keys(body).length === 1 && body.status) {
      if (!validStatuses.includes(body.status)) {
        return NextResponse.json({ success: false, message: 'Invalid combo status' }, { status: 400 });
      }
      existing.status = body.status;
      await existing.save();
      clearStoreCache();
      const populated = await Combo.findById(id)
        .populate('items.productId', 'name price originalPrice images sizes colors stock sizeStock variantStock isActive sku')
        .lean();
      return NextResponse.json({
        success: true,
        message: `Combo status updated to ${body.status}`,
        combo: populated,
      });
    }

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

    if (name !== undefined) {
      if (!String(name).trim()) {
        return NextResponse.json({ success: false, message: 'Combo name cannot be empty' }, { status: 400 });
      }
      existing.name = String(name).trim();
    }

    if (description !== undefined) {
      if (!String(description).trim()) {
        return NextResponse.json({ success: false, message: 'Combo description cannot be empty' }, { status: 400 });
      }
      existing.description = String(description).trim();
    }

    if (image !== undefined) {
      existing.image = String(image).trim();
    }

    if (startDate !== undefined) {
      existing.startDate = startDate ? new Date(startDate) : null;
    }
    if (endDate !== undefined) {
      existing.endDate = endDate ? new Date(endDate) : null;
    }
    if (existing.startDate && existing.endDate && existing.startDate > existing.endDate) {
      return NextResponse.json({ success: false, message: 'End date must be after start date' }, { status: 400 });
    }

    if (items !== undefined) {
      if (!Array.isArray(items) || items.length < 2) {
        return NextResponse.json(
          { success: false, message: 'A combo must include at least 2 products' },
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
            { success: false, message: 'Product quantity must be at least 1' },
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
      const recomputedOriginalPrice = normalizedItems.reduce((sum, item) => {
        const prod = productMap.get(String(item.productId));
        return sum + (Number(prod?.price || 0) * item.quantity);
      }, 0);

      existing.items = normalizedItems;
      existing.originalPrice = Math.round(recomputedOriginalPrice * 100) / 100;
    }

    if (comboPrice !== undefined) {
      const parsedComboPrice = Number(comboPrice);
      if (!Number.isFinite(parsedComboPrice) || parsedComboPrice <= 0) {
        return NextResponse.json({ success: false, message: 'Combo price must be positive' }, { status: 400 });
      }
      if (parsedComboPrice > existing.originalPrice) {
        return NextResponse.json(
          {
            success: false,
            message: `Combo price (₹${parsedComboPrice}) cannot exceed the original combined price (₹${existing.originalPrice})`,
          },
          { status: 400 }
        );
      }
      existing.comboPrice = Math.round(parsedComboPrice * 100) / 100;
    }

    if (status && validStatuses.includes(status)) {
      existing.status = status;
    }

    await existing.save();
    clearStoreCache();

    const populated = await Combo.findById(existing._id)
      .populate('items.productId', 'name price originalPrice images sizes colors stock sizeStock variantStock isActive sku')
      .lean();

    return NextResponse.json({
      success: true,
      message: 'Combo updated successfully',
      combo: populated,
    });
  } catch (error) {
    console.error('Admin PUT combo error:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

// DELETE /api/admin/combos/[id] - Delete or archive combo
export async function DELETE(request, { params }) {
  try {
    const authUser = getAuthUser(request);
    if (!isAdminUser(authUser)) {
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 403 });
    }

    const { id } = params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ success: false, message: 'Invalid combo ID' }, { status: 400 });
    }

    const { searchParams } = new URL(request.url);
    const archiveOnly = searchParams.get('archive') === 'true';

    await connectDB();

    if (archiveOnly) {
      const archived = await Combo.findByIdAndUpdate(
        id,
        { status: 'Archived' },
        { new: true }
      );
      if (!archived) {
        return NextResponse.json({ success: false, message: 'Combo not found' }, { status: 404 });
      }
      clearStoreCache();
      return NextResponse.json({ success: true, message: 'Combo archived successfully', combo: archived });
    }

    const deleted = await Combo.findByIdAndDelete(id);
    if (!deleted) {
      return NextResponse.json({ success: false, message: 'Combo not found' }, { status: 404 });
    }

    clearStoreCache();
    return NextResponse.json({ success: true, message: 'Combo deleted permanently' });
  } catch (error) {
    console.error('Admin DELETE combo error:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

