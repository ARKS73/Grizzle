import mongoose from 'mongoose';

const OrderItemSchema = new mongoose.Schema({
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true,
  },
  name: { type: String, required: true },
  image: { type: String, required: true },
  price: { type: Number, required: true },
  quantity: { type: Number, required: true, default: 1 },
  size: { type: String, default: 'M' },
  color: { type: String, default: 'Black' },
});

const OrderComboSelectionSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    name: { type: String, required: true },
    image: { type: String, default: '' },
    sku: { type: String, default: '' },
    size: { type: String, default: '' },
    color: { type: String, default: '' },
    variantId: { type: String, default: '' },
    quantityPerCombo: { type: Number, required: true, min: 1, default: 1 },
    totalQuantity: { type: Number, required: true, min: 1, default: 1 },
    originalUnitPrice: { type: Number, required: true, default: 0 },
    allocatedUnitPrice: { type: Number, required: true, default: 0 },
    allocatedDiscount: { type: Number, required: true, default: 0 },
  },
  { _id: false }
);

const OrderComboItemSchema = new mongoose.Schema(
  {
    comboId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Combo',
      required: true,
    },
    name: { type: String, required: true },
    slug: { type: String, default: '' },
    image: { type: String, default: '' },
    quantity: { type: Number, required: true, min: 1, default: 1 },
    originalPrice: { type: Number, required: true, default: 0 },
    comboPrice: { type: Number, required: true, default: 0 },
    discountAmount: { type: Number, required: true, default: 0 },
    selections: [OrderComboSelectionSchema],
  },
  { _id: false }
);

const OrderSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    orderItems: [OrderItemSchema],
    comboItems: [OrderComboItemSchema],
    shippingAddress: {
      fullName: { type: String, required: true },
      phone: { type: String, required: true },
      street: { type: String, required: true },
      landmark: { type: String, default: '' },
      city: { type: String, required: true },
      state: { type: String, required: true },
      postalCode: { type: String, required: true },
      country: { type: String, default: 'India' },
    },
    paymentMethod: {
      type: String,
      required: true,
      default: 'Credit Card (Mock)',
    },
    paymentResult: {
      id: String,
      status: String,
      email_address: String,
    },
    itemsPrice: { type: Number, required: true, default: 0 },
    shippingPrice: { type: Number, required: true, default: 0 },
    discountAmount: { type: Number, default: 0 },
    couponCode: { type: String, default: '' },
    totalPrice: { type: Number, required: true, default: 0 },
    isPaid: { type: Boolean, default: true },
    paidAt: Date,
    status: {
      type: String,
      enum: ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'],
      default: 'Processing',
    },
    invoiceNumber: {
      type: String,
      required: true,
      default: () => `INV-${Math.floor(100000 + Math.random() * 900000)}`,
    },
  },
  { timestamps: true }
);

export default mongoose.models.Order || mongoose.model('Order', OrderSchema);
