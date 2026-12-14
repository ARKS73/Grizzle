import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import Order from '@/models/Order';
import Product from '@/models/Product';
import Combo from '@/models/Combo';
import Coupon from '@/models/Coupon';
import User from '@/models/User';
import CityShipping from '@/models/CityShipping';
import StoreSettings from '@/models/StoreSettings';
import { getAuthUser } from '@/lib/jwt';
import { isAdminUser } from '@/lib/adminAuth';
import {
  isProductActive,
  isComboWithinPromotionWindow,
  resolveProductVariant,
  allocateComboItemPrices,
} from '@/utils/comboHelper';
import { clearStoreCache } from '@/lib/storeCache';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const authUser = getAuthUser(request);
    await connectDB();

    if (!authUser || (!authUser.userId && !authUser._id)) {
      return NextResponse.json({ success: true, orders: [] });
    }

    const userIdStr = (authUser.userId || authUser._id).toString();
    const isAdmin = isAdminUser(authUser);

    let orders = [];
    if (isAdmin) {
      orders = await Order.find({}).populate('user', 'name email').sort({ createdAt: -1 });
    } else {
      const orConditions = [];

      if (mongoose.Types.ObjectId.isValid(userIdStr)) {
        orConditions.push({ user: new mongoose.Types.ObjectId(userIdStr) });
      }
      orConditions.push({ user: userIdStr });

      if (authUser.email) {
        orConditions.push({ 'shippingAddress.email': authUser.email.toLowerCase() });
      }

      if (authUser.phone && authUser.phone.trim() !== '') {
        orConditions.push({ 'shippingAddress.phone': authUser.phone.trim() });
      }

      if (authUser.name && authUser.name.trim() !== '') {
        orConditions.push({ 'shippingAddress.fullName': authUser.name.trim() });
      }

      orders = await Order.find({ $or: orConditions }).populate('user', 'name email').sort({ createdAt: -1 });
    }

    return NextResponse.json({ success: true, orders });
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

/**
 * Performs atomic conditional stock decrements per product.
 * Supports optional MongoDB ClientSession for multi-document ACID transactions.
 */
async function deductAggregatedStock(productRequirements, session = null) {
  const appliedRollbacks = [];

  try {
    for (const [productId, reqInfo] of productRequirements.entries()) {
      const prodQuery = Product.findById(productId);
      if (session) prodQuery.session(session);
      const currentProd = await prodQuery.lean();

      if (!currentProd || currentProd.isActive === false) {
        throw new Error(`Product "${reqInfo.productName || productId}" is no longer available`);
      }

      const filter = {
        _id: new mongoose.Types.ObjectId(productId),
        isActive: { $ne: false },
        stock: { $gte: reqInfo.totalQty },
      };

      const incUpdate = {
        stock: -reqInfo.totalQty,
      };

      // Check & decrement variantStock keys atomically where defined
      for (const [varKey, varData] of reqInfo.variants.entries()) {
        const safeColor = varData.color ? String(varData.color).trim() : '';
        const safeSize = varData.size ? String(varData.size).trim() : '';

        // 1. Check variantStock exact keys
        let matchedVarKey = null;
        if (safeColor && safeSize && currentProd.variantStock?.[`${safeColor}_${safeSize}`] !== undefined) {
          matchedVarKey = `${safeColor}_${safeSize}`;
        } else if (safeColor && !safeSize) {
          if (currentProd.variantStock?.[`${safeColor}_STD`] !== undefined) {
            matchedVarKey = `${safeColor}_STD`;
          } else if (currentProd.variantStock?.[safeColor] !== undefined) {
            matchedVarKey = safeColor;
          }
        }

        if (matchedVarKey) {
          filter[`variantStock.${matchedVarKey}`] = { $gte: varData.qty };
          incUpdate[`variantStock.${matchedVarKey}`] =
            (incUpdate[`variantStock.${matchedVarKey}`] || 0) - varData.qty;
        }
      }

      // Check & decrement sizeStock keys atomically where defined
      for (const [sizeKey, sQty] of reqInfo.sizes.entries()) {
        if (currentProd.sizeStock && currentProd.sizeStock[sizeKey] !== undefined && typeof currentProd.sizeStock[sizeKey] === 'number') {
          filter[`sizeStock.${sizeKey}`] = { $gte: sQty };
          incUpdate[`sizeStock.${sizeKey}`] = (incUpdate[`sizeStock.${sizeKey}`] || 0) - sQty;
        }
      }

      const updated = await Product.findOneAndUpdate(
        filter,
        { $inc: incUpdate },
        { new: true, ...(session ? { session } : {}) }
      );

      if (!updated) {
        throw new Error(
          `Insufficient stock for "${currentProd.name}". Another customer may have just purchased the last available unit.`
        );
      }

      appliedRollbacks.push({ productId, incUpdate });
    }
  } catch (err) {
    // Manual rollback compensation if running without a MongoDB transaction session
    if (!session && appliedRollbacks.length > 0) {
      for (const rb of appliedRollbacks) {
        const revertInc = {};
        for (const [k, v] of Object.entries(rb.incUpdate)) {
          revertInc[k] = -v;
        }
        await Product.findByIdAndUpdate(rb.productId, { $inc: revertInc }).catch(() => {});
      }
    }
    throw err;
  }
}

export async function POST(request) {
  try {
    const authUser = getAuthUser(request);

    const {
      orderItems = [],
      comboItems = [],
      shippingAddress,
      paymentMethod,
      couponCode,
    } = await request.json();

    const hasRegular = Array.isArray(orderItems) && orderItems.length > 0;
    const hasCombos = Array.isArray(comboItems) && comboItems.length > 0;

    if (!hasRegular && !hasCombos) {
      return NextResponse.json({ success: false, message: 'No order items or combos provided' }, { status: 400 });
    }

    if (!shippingAddress || !shippingAddress.fullName || !shippingAddress.phone || !shippingAddress.street || !shippingAddress.city) {
      return NextResponse.json({ success: false, message: 'Complete shipping address is required' }, { status: 400 });
    }

    await connectDB();

    let userId = authUser ? (authUser.userId || authUser._id || authUser.id) : null;
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      let guestUser = await User.findOne({ email: 'guest@grizzle.in' });
      if (!guestUser) {
        guestUser = await User.create({
          name: shippingAddress?.fullName || 'Guest Customer',
          email: 'guest@grizzle.in',
          password: 'guestpassword123',
          phone: shippingAddress?.phone || '',
          role: 'customer',
        });
      }
      userId = guestUser._id;
    }

    const now = new Date();

    // Aggregated stock requirements map: productId -> { productName, totalQty, variants: Map, sizes: Map }
    const productRequirements = new Map();
    const recordStockRequirement = (product, size, color, qty) => {
      const pid = String(product._id);
      if (!productRequirements.has(pid)) {
        productRequirements.set(pid, {
          productName: product.name,
          totalQty: 0,
          variants: new Map(),
          sizes: new Map(),
        });
      }
      const entry = productRequirements.get(pid);
      entry.totalQty += qty;

      const vKey = `${color || ''}__${size || ''}`;
      const existingVar = entry.variants.get(vKey) || { color: color || '', size: size || '', qty: 0 };
      existingVar.qty += qty;
      entry.variants.set(vKey, existingVar);

      if (size) {
        const sizeKey = String(size).trim().toUpperCase();
        entry.sizes.set(sizeKey, (entry.sizes.get(sizeKey) || 0) + qty);
      }
    };

    // 1. Validate Regular Items & Calculate Server-Side Price
    const verifiedOrderItems = [];
    let regularSubtotal = 0;

    if (hasRegular) {
      const regularProdIds = orderItems
        .map((item) => (typeof item.product === 'object' ? item.product?._id : item.product))
        .filter((pid) => pid && mongoose.Types.ObjectId.isValid(pid));

      const dbProducts = await Product.find({ _id: { $in: regularProdIds } }).lean();
      const productMap = new Map(dbProducts.map((p) => [String(p._id), p]));

      for (const item of orderItems) {
        const prodIdStr = String(typeof item.product === 'object' ? item.product?._id : item.product || '');
        const dbProd = productMap.get(prodIdStr);

        if (!dbProd || !isProductActive(dbProd)) {
          return NextResponse.json(
            { success: false, message: `Product "${item.name || prodIdStr}" is currently inactive or unavailable` },
            { status: 400 }
          );
        }

        const qty = parseInt(item.quantity || 1, 10);
        if (!Number.isFinite(qty) || qty < 1) {
          return NextResponse.json({ success: false, message: 'Invalid item quantity' }, { status: 400 });
        }

        const variantCheck = resolveProductVariant(dbProd, item.size, item.color, {
          allowSizeSelection: true,
          allowColorSelection: true,
        });

        if (!variantCheck.valid) {
          return NextResponse.json({ success: false, message: variantCheck.error }, { status: 400 });
        }

        const unitPrice = Number(dbProd.price || 0);
        regularSubtotal += unitPrice * qty;

        recordStockRequirement(dbProd, variantCheck.selectedSize, variantCheck.selectedColor, qty);

        verifiedOrderItems.push({
          product: dbProd._id,
          name: dbProd.name,
          image: variantCheck.colorObj?.image || dbProd.images?.[0] || item.image || '',
          price: unitPrice,
          quantity: qty,
          size: variantCheck.selectedSize || 'Standard',
          color: variantCheck.selectedColor || 'Standard',
        });
      }
    }

    // 2. Validate Combo Items & Calculate Server-Side Combo Price + Child Snapshots
    const verifiedComboItems = [];
    let comboSubtotal = 0;

    if (hasCombos) {
      const comboIds = comboItems
        .map((c) => c.comboId)
        .filter((cid) => cid && mongoose.Types.ObjectId.isValid(cid));

      if (comboIds.length !== comboItems.length) {
        return NextResponse.json({ success: false, message: 'Invalid combo ID in order' }, { status: 400 });
      }

      const dbCombos = await Combo.find({ _id: { $in: comboIds } })
        .populate('items.productId')
        .lean();
      const comboMap = new Map(dbCombos.map((c) => [String(c._id), c]));

      for (const reqCombo of comboItems) {
        const dbCombo = comboMap.get(String(reqCombo.comboId));
        if (!dbCombo || !isComboWithinPromotionWindow(dbCombo, now)) {
          return NextResponse.json(
            {
              success: false,
              message: `Combo "${dbCombo?.name || 'Bundle'}" is inactive or its promotion period has expired`,
            },
            { status: 400 }
          );
        }

        const comboQty = parseInt(reqCombo.quantity || 1, 10);
        if (!Number.isFinite(comboQty) || comboQty < 1) {
          return NextResponse.json({ success: false, message: 'Invalid combo quantity' }, { status: 400 });
        }

        const reqSelections = Array.isArray(reqCombo.selections) ? reqCombo.selections : [];
        if (reqSelections.length !== dbCombo.items.length) {
          return NextResponse.json(
            { success: false, message: `Incomplete variant selections for combo "${dbCombo.name}"` },
            { status: 400 }
          );
        }

        const selectionByProdId = new Map(
          reqSelections.map((s) => [String(s.productId || ''), s])
        );

        const comboProdMap = new Map();
        for (const it of dbCombo.items) {
          if (it.productId && it.productId._id) {
            comboProdMap.set(String(it.productId._id), it.productId);
          }
        }

        const allocation = allocateComboItemPrices(dbCombo, comboQty, comboProdMap);
        const childSnapshots = [];

        for (const comboItem of dbCombo.items) {
          const dbProd = comboItem.productId;
          if (!dbProd || !isProductActive(dbProd)) {
            return NextResponse.json(
              {
                success: false,
                message: `Product "${dbProd?.name || 'item'}" inside combo "${dbCombo.name}" is currently inactive`,
              },
              { status: 400 }
            );
          }

          const pid = String(dbProd._id);
          const userSel = selectionByProdId.get(pid);
          if (!userSel) {
            return NextResponse.json(
              { success: false, message: `Missing variant selection for "${dbProd.name}" in "${dbCombo.name}"` },
              { status: 400 }
            );
          }

          const variantCheck = resolveProductVariant(
            dbProd,
            userSel.selectedSize,
            userSel.selectedColor,
            comboItem
          );

          if (!variantCheck.valid) {
            return NextResponse.json({ success: false, message: variantCheck.error }, { status: 400 });
          }

          const qtyPerCombo = comboItem.quantity || 1;
          const totalUnitsNeeded = comboQty * qtyPerCombo;

          recordStockRequirement(dbProd, variantCheck.selectedSize, variantCheck.selectedColor, totalUnitsNeeded);

          const origUnitPrice = Number(dbProd.price || 0);
          const allocatedUnitPrice = Math.round(origUnitPrice * allocation.ratio * 100) / 100;
          const allocatedDiscount = Math.max(0, Math.round((origUnitPrice - allocatedUnitPrice) * totalUnitsNeeded * 100) / 100);

          childSnapshots.push({
            product: dbProd._id,
            name: dbProd.name,
            image: variantCheck.colorObj?.image || dbProd.images?.[0] || '',
            sku: dbProd.sku || '',
            size: variantCheck.selectedSize || 'Standard',
            color: variantCheck.selectedColor || 'Standard',
            variantId: variantCheck.variantId,
            quantityPerCombo: qtyPerCombo,
            totalQuantity: totalUnitsNeeded,
            originalUnitPrice: origUnitPrice,
            allocatedUnitPrice,
            allocatedDiscount,
          });
        }

        comboSubtotal += Number(dbCombo.comboPrice || 0) * comboQty;

        verifiedComboItems.push({
          comboId: dbCombo._id,
          name: dbCombo.name,
          slug: dbCombo.slug,
          image: dbCombo.image || childSnapshots[0]?.image || '',
          quantity: comboQty,
          originalPrice: allocation.originalPrice,
          comboPrice: Number(dbCombo.comboPrice || 0),
          discountAmount: allocation.discountAmount,
          selections: childSnapshots,
        });
      }
    }

    // 3. Server-Side Subtotal, Coupon Discount & Shipping Calculation (NEVER trust client prices)
    const serverItemsPrice = Math.round((regularSubtotal + comboSubtotal) * 100) / 100;
    let serverDiscountAmount = 0;
    let verifiedCouponCode = '';

    if (couponCode && String(couponCode).trim()) {
      const upperCode = String(couponCode).trim().toUpperCase();
      const dbCoupon = await Coupon.findOne({
        code: upperCode,
        isActive: true,
        expirationDate: { $gte: now },
      }).lean();

      if (!dbCoupon) {
        return NextResponse.json(
          { success: false, message: `Offer code "${upperCode}" is invalid or expired` },
          { status: 400 }
        );
      }

      if (serverItemsPrice < (dbCoupon.minPurchase || 0)) {
        return NextResponse.json(
          { success: false, message: `Minimum order of ₹${dbCoupon.minPurchase} required for "${upperCode}"` },
          { status: 400 }
        );
      }

      if (dbCoupon.isOneTimePerUser) {
        const existingUsed = await Order.findOne({
          $or: [
            { user: userId },
            ...(shippingAddress.phone ? [{ 'shippingAddress.phone': shippingAddress.phone }] : []),
          ],
          couponCode: upperCode,
          status: { $ne: 'Cancelled' },
        }).lean();

        if (existingUsed) {
          return NextResponse.json(
            { success: false, message: `Offer code "${upperCode}" can only be used once per customer` },
            { status: 400 }
          );
        }
      }

      verifiedCouponCode = upperCode;
      if (dbCoupon.discountType === 'percentage') {
        serverDiscountAmount = Math.round(((serverItemsPrice * dbCoupon.discountValue) / 100) * 100) / 100;
      } else {
        serverDiscountAmount = Math.min(serverItemsPrice, Number(dbCoupon.discountValue || 0));
      }
    }

    const [storeSettings, cityRates] = await Promise.all([
      StoreSettings.findOne().lean(),
      CityShipping.find({}).lean(),
    ]);

    let serverShippingPrice = 0;
    if (!storeSettings?.freeShippingMode) {
      const targetCity = String(shippingAddress.city || '').trim().toLowerCase();
      const matchedCity = cityRates.find((r) => String(r.city || '').trim().toLowerCase() === targetCity);
      serverShippingPrice = matchedCity
        ? Number(matchedCity.shippingFee || 0)
        : Number(storeSettings?.defaultShippingFee !== undefined ? storeSettings.defaultShippingFee : 49);
    }

    const serverTotalPrice = Math.max(
      0,
      Math.round((serverItemsPrice - serverDiscountAmount + serverShippingPrice) * 100) / 100
    );

    const orderPayload = {
      user: userId,
      orderItems: verifiedOrderItems,
      comboItems: verifiedComboItems,
      shippingAddress,
      paymentMethod: paymentMethod || 'Cash on Delivery (COD)',
      itemsPrice: serverItemsPrice,
      shippingPrice: serverShippingPrice,
      discountAmount: serverDiscountAmount,
      couponCode: verifiedCouponCode,
      totalPrice: serverTotalPrice,
      isPaid: paymentMethod && !paymentMethod.includes('COD'),
      paidAt: paymentMethod && !paymentMethod.includes('COD') ? new Date() : undefined,
      status: 'Processing',
      invoiceNumber: `INV-${Math.floor(100000 + Math.random() * 900000)}`,
    };

    // 4. Execute Stock Deduction + Order Creation inside MongoDB Transaction (with standalone fallback)
    let createdOrder = null;
    let session = null;

    try {
      session = await mongoose.startSession();
      await session.withTransaction(async () => {
        await deductAggregatedStock(productRequirements, session);
        const [doc] = await Order.create([orderPayload], { session });
        createdOrder = doc;

        if (authUser && (authUser.userId || authUser._id)) {
          const targetUserId = authUser.userId || authUser._id;
          await User.findByIdAndUpdate(
            targetUserId,
            {
              cart: [],
              comboCart: [],
              ...(shippingAddress.phone ? { phone: shippingAddress.phone } : {}),
              address: {
                street: shippingAddress.street || '',
                city: shippingAddress.city || '',
                state: shippingAddress.state || '',
                postalCode: shippingAddress.postalCode || '',
                country: shippingAddress.country || 'India',
              },
            },
            { session }
          );
        }
      });
    } catch (txErr) {
      const msg = String(txErr?.message || '');
      const isUnsupportedTx =
        txErr?.code === 20 ||
        msg.includes('Transaction numbers are only allowed on a replica set') ||
        msg.includes('does not support transactions');

      if (!isUnsupportedTx) {
        return NextResponse.json(
          { success: false, message: msg || 'Insufficient stock or checkout conflict' },
          { status: 400 }
        );
      }

      // Fallback for standalone MongoDB: atomic conditional updates with manual rollback on error
      try {
        await deductAggregatedStock(productRequirements, null);
        createdOrder = await Order.create(orderPayload);

        if (authUser && (authUser.userId || authUser._id)) {
          const targetUserId = authUser.userId || authUser._id;
          await User.findByIdAndUpdate(targetUserId, {
            cart: [],
            comboCart: [],
            ...(shippingAddress.phone ? { phone: shippingAddress.phone } : {}),
            address: {
              street: shippingAddress.street || '',
              city: shippingAddress.city || '',
              state: shippingAddress.state || '',
              postalCode: shippingAddress.postalCode || '',
              country: shippingAddress.country || 'India',
            },
          });
        }
      } catch (fallbackErr) {
        return NextResponse.json(
          { success: false, message: fallbackErr.message || 'Insufficient stock for checkout' },
          { status: 400 }
        );
      }
    } finally {
      if (session) {
        await session.endSession();
      }
    }

    clearStoreCache();

    // 5. Trigger Google Sheets Webhook (non-blocking)
    if (process.env.GOOGLE_SHEETS_WEBHOOK_URL && createdOrder) {
      try {
        const regularLines = verifiedOrderItems.map(
          (i, idx) => `${idx + 1}. ${i.name}\n   [ Qty: ${i.quantity} | Size: ${i.size} | Color: ${i.color} ]`
        );
        const comboLines = verifiedComboItems.map((c, idx) => {
          const childText = (c.selections || [])
            .map((s) => `     - ${s.name} (${s.size} / ${s.color}) x ${s.totalQuantity}`)
            .join('\n');
          return `Combo ${idx + 1}. ${c.name} (Qty: ${c.quantity})\n${childText}`;
        });

        fetch(process.env.GOOGLE_SHEETS_WEBHOOK_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          redirect: 'follow',
          body: JSON.stringify({
            orderId: createdOrder._id.toString(),
            invoiceNumber: createdOrder.invoiceNumber,
            date: new Date(createdOrder.createdAt || Date.now()).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
            customerName: shippingAddress.fullName || '',
            phone: shippingAddress.phone || '',
            street: shippingAddress.street || '',
            city: shippingAddress.city || '',
            state: shippingAddress.state || '',
            postalCode: shippingAddress.postalCode || '',
            country: shippingAddress.country || 'India',
            products: [...regularLines, ...comboLines].join('\n'),
            couponCode: verifiedCouponCode,
            paymentMethod: createdOrder.paymentMethod,
            totalPrice: createdOrder.totalPrice,
            status: createdOrder.status || 'Processing',
          }),
        }).catch((err) => console.error('Google Sheet Webhook Error:', err));
      } catch (sheetErr) {
        console.error('Failed to trigger Google Sheet webhook:', sheetErr);
      }
    }

    return NextResponse.json({
      success: true,
      message: 'Order placed successfully!',
      order: createdOrder,
    });
  } catch (error) {
    console.error('Order creation error:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
