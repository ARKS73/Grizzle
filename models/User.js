import mongoose from 'mongoose';

const UserSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
    },
    phone: {
      type: String,
      default: '',
    },
    role: {
      type: String,
      enum: ['customer', 'admin'],
      default: 'customer',
    },
    profileImage: {
      type: String,
      default: '',
    },
    isVerified: {
      type: Boolean,
      default: true,
    },
    isBlocked: {
      type: Boolean,
      default: false,
    },
    address: {
      street: { type: String, default: '' },
      city: { type: String, default: '' },
      state: { type: String, default: '' },
      postalCode: { type: String, default: '' },
      country: { type: String, default: 'India' },
    },
    cart: [
      {
        product: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Product',
          required: true,
        },
        size: { type: String, default: 'M' },
        color: { type: String, default: 'Default' },
        quantity: { type: Number, default: 1 },
      },
    ],
    comboCart: [
      {
        combo: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Combo',
          required: true,
        },
        quantity: { type: Number, default: 1, min: 1 },
        selectionSignature: { type: String, required: true },
        selections: [
          {
            productId: {
              type: mongoose.Schema.Types.ObjectId,
              ref: 'Product',
              required: true,
            },
            quantity: { type: Number, default: 1, min: 1 },
            selectedSize: { type: String, default: '' },
            selectedColor: { type: String, default: '' },
            variantId: { type: String, default: '' },
          },
        ],
      },
    ],
    resetToken: String,
    resetTokenExpiry: Date,
    resetOtp: String,
    resetOtpExpiry: Date,
    isMfaEnabled: {
      type: Boolean,
      default: false,
    },
    mfaSecret: {
      type: String,
      default: '',
    },
    failedLoginAttempts: {
      type: Number,
      default: 0,
    },
    lockUntil: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

export default mongoose.models.User || mongoose.model('User', UserSchema);
