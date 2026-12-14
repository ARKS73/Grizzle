import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Coupon from '@/models/Coupon';
import Order from '@/models/Order';
import { getAuthUser } from '@/lib/jwt';
import { isAdminUser } from '@/lib/adminAuth';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const code = searchParams.get('code');

    if (!code) {
      const authUser = getAuthUser(request);
      if (!isAdminUser(authUser)) {
        return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 403 });
      }
    }

    await connectDB();

    if (code) {
      const coupon = await Coupon.findOne({
        code: code.toUpperCase(),
        isActive: true,
        expirationDate: { $gte: new Date() },
      });

      if (!coupon) {
        return NextResponse.json({ success: false, message: 'Invalid or expired coupon code' }, { status: 404 });
      }

      // If one-time per customer coupon, check customer's order history
      if (coupon.isOneTimePerUser) {
        const authUser = getAuthUser(request);
        if (authUser && (authUser.userId || authUser._id)) {
          const userIdStr = (authUser.userId || authUser._id).toString();
          const orConditions = [{ user: userIdStr }];
          if (authUser.email) {
            orConditions.push({ 'shippingAddress.email': authUser.email.toLowerCase() });
          }

          const existingOrder = await Order.findOne({
            $or: orConditions,
            couponCode: coupon.code.toUpperCase(),
            status: { $ne: 'Cancelled' },
          });

          if (existingOrder) {
            return NextResponse.json({
              success: false,
              message: `Coupon "${coupon.code}" is valid for 1-time use only and has already been redeemed on your previous order.`,
            }, { status: 400 });
          }
        }
      }

      return NextResponse.json({ success: true, coupon });
    }

    const [coupons, couponOrders] = await Promise.all([
      Coupon.find({}).sort({ createdAt: -1 }).lean(),
      Order.find({ couponCode: { $exists: true, $ne: '' } })
        .select('couponCode discountAmount totalPrice status user shippingAddress.phone shippingAddress.fullName createdAt')
        .lean(),
    ]);

    const statsByCode = new Map();
    for (const order of couponOrders) {
      const cCode = String(order.couponCode || '').trim().toUpperCase();
      if (!cCode) continue;

      if (!statsByCode.has(cCode)) {
        statsByCode.set(cCode, {
          code: cCode,
          usageCount: 0,
          cancelledCount: 0,
          totalDiscountGiven: 0,
          totalRevenue: 0,
          uniqueBuyerSet: new Set(),
          lastUsedAt: null,
        });
      }

      const entry = statsByCode.get(cCode);
      if (order.status === 'Cancelled') {
        entry.cancelledCount += 1;
      } else {
        entry.usageCount += 1;
        entry.totalDiscountGiven += Number(order.discountAmount || 0);
        entry.totalRevenue += Number(order.totalPrice || 0);
        const buyerKey =
          (order.user ? String(order.user) : '') ||
          (order.shippingAddress?.phone ? String(order.shippingAddress.phone) : '') ||
          (order.shippingAddress?.fullName ? String(order.shippingAddress.fullName) : '');
        if (buyerKey) entry.uniqueBuyerSet.add(buyerKey);
      }

      if (!entry.lastUsedAt || new Date(order.createdAt) > new Date(entry.lastUsedAt)) {
        entry.lastUsedAt = order.createdAt;
      }
    }

    const couponCodesSet = new Set();
    const enrichedCoupons = coupons.map((c) => {
      const upper = String(c.code || '').toUpperCase();
      couponCodesSet.add(upper);
      const stat = statsByCode.get(upper);
      return {
        ...c,
        analytics: {
          usageCount: stat ? stat.usageCount : 0,
          cancelledCount: stat ? stat.cancelledCount : 0,
          uniqueCustomersCount: stat ? stat.uniqueBuyerSet.size : 0,
          totalDiscountGiven: stat ? Math.round(stat.totalDiscountGiven) : 0,
          totalRevenue: stat ? Math.round(stat.totalRevenue) : 0,
          lastUsedAt: stat ? stat.lastUsedAt : null,
        },
      };
    });

    const unlinkedOfferStats = [];
    for (const [cCode, stat] of statsByCode.entries()) {
      if (!couponCodesSet.has(cCode)) {
        unlinkedOfferStats.push({
          code: cCode,
          usageCount: stat.usageCount,
          cancelledCount: stat.cancelledCount,
          uniqueCustomersCount: stat.uniqueBuyerSet.size,
          totalDiscountGiven: Math.round(stat.totalDiscountGiven),
          totalRevenue: Math.round(stat.totalRevenue),
          lastUsedAt: stat.lastUsedAt,
        });
      }
    }

    return NextResponse.json({
      success: true,
      coupons: enrichedCoupons,
      unlinkedOfferStats,
    });
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const authUser = getAuthUser(request);
    if (!isAdminUser(authUser)) {
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 403 });
    }

    const { code, discountType, discountValue, minPurchase, expirationDate, isOneTimePerUser } = await request.json();
    if (!code || !discountValue) {
      return NextResponse.json({ success: false, message: 'Code and discount value required' }, { status: 400 });
    }

    await connectDB();
    const coupon = await Coupon.create({
      code: code.toUpperCase(),
      discountType: discountType || 'percentage',
      discountValue: parseFloat(discountValue),
      minPurchase: parseFloat(minPurchase || 0),
      expirationDate: expirationDate ? new Date(expirationDate) : new Date('2028-12-31'),
      isOneTimePerUser: Boolean(isOneTimePerUser),
    });

    return NextResponse.json({ success: true, coupon });
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
