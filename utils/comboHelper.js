import { getProductVariantStock } from '@/utils/stockHelper';

export function isProductActive(product) {
  return Boolean(product && product._id && product.isActive !== false);
}

export function isComboWithinPromotionWindow(combo, now = new Date()) {
  if (!combo || combo.status !== 'Active') return false;
  if (combo.startDate && new Date(combo.startDate) > now) return false;
  if (combo.endDate && new Date(combo.endDate) < now) return false;
  return true;
}

export function getProductSelectionCapabilities(product, comboItemConfig = {}) {
  const sizes = Array.isArray(product?.sizes) ? product.sizes.filter(Boolean) : [];
  const colors = Array.isArray(product?.colors) ? product.colors.filter((c) => c && c.name) : [];

  const allowSize = comboItemConfig.allowSizeSelection !== false;
  const allowColor = comboItemConfig.allowColorSelection !== false;

  return {
    sizes,
    colors,
    requiresSize: allowSize && sizes.length > 0,
    requiresColor: allowColor && colors.length > 0,
    hasSizes: sizes.length > 0,
    hasColors: colors.length > 0,
  };
}

/**
 * Validates and resolves a customer's selected size and color against the real Product document.
 * Returns { valid, error, selectedSize, selectedColor, variantId, availableStock, colorObj }
 */
export function resolveProductVariant(product, selectedSize, selectedColor, comboItemConfig = {}) {
  if (!isProductActive(product)) {
    return {
      valid: false,
      error: `"${product?.name || 'Product'}" is currently inactive or unavailable`,
      availableStock: 0,
    };
  }

  const caps = getProductSelectionCapabilities(product, comboItemConfig);

  let resolvedSize = selectedSize ? String(selectedSize).trim() : '';
  let resolvedColor = selectedColor ? String(selectedColor).trim() : '';

  if (caps.requiresSize) {
    if (!resolvedSize) {
      return { valid: false, error: `Please select a size for "${product.name}"`, availableStock: 0 };
    }
    const matchedSize = caps.sizes.find((s) => s.toUpperCase() === resolvedSize.toUpperCase());
    if (!matchedSize) {
      return {
        valid: false,
        error: `Size "${resolvedSize}" is not valid for "${product.name}"`,
        availableStock: 0,
      };
    }
    resolvedSize = matchedSize;
  } else {
    // If product has sizes but admin disabled size selection, or product has no sizes
    resolvedSize = caps.hasSizes ? caps.sizes[0] : '';
  }

  let matchedColorObj = null;
  if (caps.requiresColor) {
    if (!resolvedColor) {
      return { valid: false, error: `Please select a colour for "${product.name}"`, availableStock: 0 };
    }
    matchedColorObj = caps.colors.find(
      (c) => c.name.trim().toLowerCase() === resolvedColor.toLowerCase()
    );
    if (!matchedColorObj) {
      return {
        valid: false,
        error: `Colour "${resolvedColor}" is not valid for "${product.name}"`,
        availableStock: 0,
      };
    }
    resolvedColor = matchedColorObj.name;
  } else {
    if (caps.hasColors) {
      matchedColorObj = caps.colors[0];
      resolvedColor = matchedColorObj.name;
    } else {
      resolvedColor = '';
    }
  }

  // Explicitly reject if variantStock contains explicit keys for this product and this combination is 0 or invalid
  const availableStock = getProductVariantStock(product, resolvedSize, resolvedColor);

  const colorPart = matchedColorObj?._id
    ? String(matchedColorObj._id)
    : (resolvedColor || 'STD');
  const sizePart = resolvedSize || 'STD';
  const variantId = `${product._id}:${colorPart}:${sizePart}`;

  if (availableStock <= 0) {
    return {
      valid: false,
      error: `"${product.name}" (${[resolvedSize, resolvedColor].filter(Boolean).join(' / ') || 'Standard'}) is out of stock`,
      selectedSize: resolvedSize,
      selectedColor: resolvedColor,
      variantId,
      availableStock: 0,
      colorObj: matchedColorObj,
    };
  }

  return {
    valid: true,
    error: null,
    selectedSize: resolvedSize,
    selectedColor: resolvedColor,
    variantId,
    availableStock,
    colorObj: matchedColorObj,
  };
}

export function buildComboSelectionSignature(comboId, selections = []) {
  const normalized = selections
    .map((s) => ({
      productId: String(s.productId?._id || s.productId || ''),
      selectedSize: String(s.selectedSize || '').trim(),
      selectedColor: String(s.selectedColor || '').trim(),
      variantId: String(s.variantId || '').trim(),
    }))
    .sort((a, b) => a.productId.localeCompare(b.productId));

  return `${String(comboId)}::${normalized
    .map((n) => `${n.productId}|${n.selectedSize}|${n.selectedColor}`)
    .join(';')}`;
}

export function allocateComboItemPrices(combo, comboQty = 1, productMap = new Map()) {
  const origTotal = combo.originalPrice > 0
    ? combo.originalPrice
    : combo.items.reduce((sum, it) => {
        const prod = productMap.get(String(it.productId?._id || it.productId));
        return sum + (prod?.price || 0) * (it.quantity || 1);
      }, 0);

  const totalComboPaid = (combo.comboPrice || 0) * comboQty;
  const totalOrigPaid = origTotal * comboQty;
  const totalComboDiscount = Math.max(0, totalOrigPaid - totalComboPaid);

  const ratio = origTotal > 0 ? combo.comboPrice / origTotal : 1;

  return {
    originalPrice: origTotal,
    comboPrice: combo.comboPrice,
    discountAmount: totalComboDiscount,
    ratio,
  };
}

