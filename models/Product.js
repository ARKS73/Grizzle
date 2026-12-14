import mongoose from 'mongoose';

const ColorSchema = new mongoose.Schema({
  name: { type: String, required: true },
  hex: { type: String, required: true },
  image: { type: String, default: '' },
  images: { type: [String], default: [] },
});


const ProductSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      lowercase: true,
    },
    description: {
      type: String,
      required: [true, 'Product description is required'],
    },
    category: {
      type: String,
      required: [true, 'Product category is required'],
    },
    gender: {
      type: String,
      enum: ['Men', 'Women', 'Unisex'],
      default: 'Unisex',
    },
    price: {
      type: Number,
      required: [true, 'Price is required'],
      min: 0,
    },
    originalPrice: {
      type: Number,
      default: 0,
    },
    sizes: {
      type: [String],
      enum: ['S', 'M', 'L', 'XL', 'XXL', '3XL'],
      default: ['S', 'M', 'L', 'XL'],
    },
    colors: [ColorSchema],
    sizeStock: {
      type: Object,
      default: {},
    },
    variantStock: {
      type: Object,
      default: {},
    },
    stock: {
      type: Number,
      required: [true, 'Stock count is required'],
      default: 20,
    },
    ratings: {
      type: Number,
      default: 0,
    },
    numReviews: {
      type: Number,
      default: 0,
    },
    images: {
      type: [String],
      required: true,
    },
    discountPercentage: {
      type: Number,
      default: 0,
    },
    fabricFit: {
      type: String,
      default: '',
    },
    designStory: {
      type: String,
      default: '',
    },
    sizeCharts: [
      {
        title: { type: String, default: 'Standard Size Chart' },
        columns: { type: [String], default: [] },
        rows: { type: [[String]], default: [] },
      },
    ],
    sizeChartTips: {
      type: String,
      default: '',
    },
    isFeatured: {
      type: Boolean,
      default: false,
    },
    isTrending: {
      type: Boolean,
      default: false,
    },
    isBestSeller: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    sku: {
      type: String,
      default: '',
      trim: true,
    },
  },
  { timestamps: true }
);

ProductSchema.index({ slug: 1 });
ProductSchema.index({ category: 1 });
ProductSchema.index({ gender: 1 });
ProductSchema.index({ price: 1 });
ProductSchema.index({ isFeatured: 1 });
ProductSchema.index({ isTrending: 1 });
ProductSchema.index({ isBestSeller: 1 });
ProductSchema.index({ isActive: 1 });
ProductSchema.index({ createdAt: -1 });
ProductSchema.index({ category: 1, createdAt: -1 });

export default mongoose.models.Product || mongoose.model('Product', ProductSchema);
