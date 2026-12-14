import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectDB from '@/lib/mongodb';
import Coupon from '@/models/Coupon';
import Order from '@/models/Order';
import { getAuthUser } from '@/lib/jwt';
import { isAdminUser } from '@/lib/adminAuth';

export const dynamic = 'force-dynamic';

// GET /api/coupons/[id]/usage - Admin detailed analytics & buyers for a specific offer code (accepts Coupon _id or code string)
export async function GET(request, { params }) {
  try {
    const authUser = getAuthUser(request);
    if (!isAdminUser(authUser)) {
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 403 });
    }

    const { id } = params;
    await connectDB();

    let coupon = null;
    let targetCode = '';

    if (id && mongoose.Types.ObjectId.isValid(id)) {
      coupon = await Coupon.findById(id).lean();
      if (coupon) targetCode = coupon.code;
    }

    if (!targetCode && id) {
      targetCode = decodeURIComponent(id).trim().toUpperCase();
      coupon = await Coupon.findOne({ code: targetCode }).lean();
    }

    if (!targetCode) {
      return NextResponse.json({ success: false, message: 'Coupon or offer code not found' }, { status: 404 });
    }

    const orders = await Order.find({ couponCode: targetCode })
      .populate('user', 'name email phone')
      .sort({ createdAt: -1 })
      .lean();

    const uniqueBuyers = new Set();
    let validOrdersCount = 0;
    let cancelledOrdersCount = 0;
    let totalDiscountGiven = 0;
    let totalRevenueGenerated = 0;

    const mappedOrders = orders.map((order) => {
      const isCancelled = order.status === 'Cancelled';
      if (isCancelled) {
        cancelledOrdersCount += 1;
      } else {
        validOrdersCount += 1;
        totalDiscountGiven += Number(order.discountAmount || 0);
        totalRevenueGenerated += Number(order.totalPrice || 0);
        const buyerKey =
          (order.user?._id ? String(order.user._id) : '') ||
          (order.shippingAddress?.phone || '') ||
          (order.shippingAddress?.fullName || '');
        if (buyerKey) uniqueBuyers.add(buyerKey);
      }

      const regularItemsCount = (order.orderItems || []).reduce((s, i) => s + (i.quantity || 1), 0);
      const comboItemsCount = (order.comboItems || []).reduce((s, c) => s + (c.quantity || 1), 0);

      return {
        _id: order._id,
        invoiceNumber: order.invoiceNumber,
        createdAt: order.createdAt,
        status: order.status,
        paymentMethod: order.paymentMethod,
        customerName: order.shippingAddress?.fullName || order.user?.name || 'Customer',
        customerEmail: order.user?.email || 'N/A',
        customerPhone: order.shippingAddress?.phone || order.user?.phone || 'N/A',
        city: order.shippingAddress?.city || '',
        state: order.shippingAddress?.state || '',
        itemsPrice: order.itemsPrice || 0,
        discountAmount: order.discountAmount || 0,
        shippingPrice: order.shippingPrice || 0,
        totalPrice: order.totalPrice || 0,
        itemsCount: regularItemsCount + comboItemsCount,
        orderItems: order.orderItems || [],
        comboItems: order.comboItems || [],
      };
    });

    return NextResponse.json({
      success: true,
      code: targetCode,
      coupon,
      summary: {
        totalOrders: orders.length,
        validOrdersCount,
        cancelledOrdersCount,
        uniqueCustomersCount: uniqueBuyers.size,
        totalDiscountGiven: Math.round(totalDiscountGiven),
        totalRevenueGenerated: Math.round(totalRevenueGenerated),
      },
      orders: mappedOrders,
    });
  } catch (error) {
    console.error('Coupon usage analytics error:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

