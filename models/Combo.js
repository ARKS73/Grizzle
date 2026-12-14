import mongoose from 'mongoose';

const ComboItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
    allowSizeSelection: {
      type: Boolean,
      default: true,
    },
    allowColorSelection: {
      type: Boolean,
      default: true,
    },
  },
  { _id: false }
);

const ComboSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Combo name is required'],
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      required: [true, 'Combo description is required'],
      trim: true,
    },
    image: {
      type: String,
      default: '',
    },
    items: {
      type: [ComboItemSchema],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length >= 2,
        message: 'A combo must contain at least 2 products',
      },
    },
    originalPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    comboPrice: {
      type: Number,
      required: true,
      min: [1, 'Combo price must be positive'],
    },
    startDate: {
      type: Date,
      default: null,
    },
    endDate: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['Draft', 'Active', 'Inactive', 'Archived'],
      default: 'Draft',
    },
  },
  { timestamps: true }
);

ComboSchema.index({ status: 1 });
ComboSchema.index({ startDate: 1, endDate: 1 });
ComboSchema.index({ createdAt: -1 });

export default mongoose.models.Combo || mongoose.model('Combo', ComboSchema);

