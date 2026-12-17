const CATEGORIES = [
  'Electronics',
  'Peripherals',
  'Networking',
  'Storage',
  'Furniture',
  'Office Supplies',
];

const STATUSES = ['In Stock', 'Low Stock', 'Out of Stock', 'Discontinued'];

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 500 * 1024; // 500 KB (512,000 bytes)

function hasControlChars(str) {
  return /[\u0000-\u001F\u007F]/.test(str);
}

function cleanString(val) {
  if (typeof val !== 'string') return '';
  return val.trim();
}

function detectMagicMime(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) {
    if (Buffer.isBuffer(buf) && buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
      return 'image/jpeg';
    }
    if (
      Buffer.isBuffer(buf) &&
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    ) {
      return 'image/png';
    }
    return null;
  }

  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

function validateImageDataUrl(imageData) {
  if (typeof imageData !== 'string' || !imageData.trim()) {
    return { error: 'Product image is required.' };
  }

  const match = imageData.trim().match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    return { error: 'Image must be a valid JPG, PNG, or WebP file.' };
  }

  const declaredMime = match[1];
  const base64Payload = match[2];

  if (!ALLOWED_IMAGE_MIMES.has(declaredMime)) {
    return { error: 'Unsupported image type. Allowed: JPG, PNG, WebP.' };
  }

  const buffer = Buffer.from(base64Payload, 'base64');
  if (!buffer || buffer.length === 0) {
    return { error: 'Uploaded image is empty.' };
  }

  if (buffer.length > MAX_IMAGE_BYTES) {
    return { error: `Image exceeds the 500 KB limit (${Math.ceil(buffer.length / 1024)} KB received).` };
  }

  const detectedMime = detectMagicMime(buffer);
  if (!detectedMime || detectedMime !== declaredMime) {
    return { error: 'Image file signature does not match declared JPG, PNG, or WebP format.' };
  }

  return {
    mime: detectedMime,
    buffer,
  };
}

function validateProductInput(body, { requireImage = true } = {}) {
  const errors = [];
  if (!body || typeof body !== 'object') {
    return { errors: ['Request payload must be a JSON object.'], data: null };
  }

  const sku = cleanString(body.sku);
  if (!/^[A-Za-z0-9_-]{2,40}$/.test(sku)) {
    errors.push('SKU must be 2-40 characters using letters, numbers, hyphens, or underscores.');
  }

  const name = cleanString(body.name);
  if (name.length < 2 || name.length > 150 || hasControlChars(name)) {
    errors.push('Product Name must be 2-150 valid characters.');
  }

  const category = cleanString(body.category);
  if (!CATEGORIES.includes(category)) {
    errors.push('Category must be one of the allowed categories.');
  }

  const brand = cleanString(body.brand);
  if (brand.length < 1 || brand.length > 100 || hasControlChars(brand)) {
    errors.push('Brand must be 1-100 valid characters.');
  }

  const unitPriceRaw = Number(body.unit_price);
  if (!Number.isFinite(unitPriceRaw) || unitPriceRaw < 0 || unitPriceRaw > 9999999.99) {
    errors.push('Unit Price must be a valid number between 0 and 9,999,999.99.');
  }
  const unit_price = Number.isFinite(unitPriceRaw) ? Math.round(unitPriceRaw * 100) / 100 : 0;

  const quantityRaw = Number(body.quantity);
  if (!Number.isInteger(quantityRaw) || quantityRaw < 0 || quantityRaw > 1000000) {
    errors.push('Quantity must be a whole number between 0 and 1,000,000.');
  }

  const reorderRaw = Number(body.reorder_level);
  if (!Number.isInteger(reorderRaw) || reorderRaw < 0 || reorderRaw > 1000000) {
    errors.push('Reorder Level must be a whole number between 0 and 1,000,000.');
  }

  const supplier = cleanString(body.supplier);
  if (supplier.length < 2 || supplier.length > 120 || hasControlChars(supplier)) {
    errors.push('Supplier must be 2-120 valid characters.');
  }

  const warehouse_location = cleanString(body.warehouse_location);
  if (warehouse_location.length < 2 || warehouse_location.length > 80 || hasControlChars(warehouse_location)) {
    errors.push('Warehouse Location must be 2-80 valid characters.');
  }

  const status = cleanString(body.status);
  if (!STATUSES.includes(status)) {
    errors.push('Status must be In Stock, Low Stock, Out of Stock, or Discontinued.');
  }

  let image = null;
  if (body.imageData !== undefined && body.imageData !== null && String(body.imageData).trim() !== '') {
    const imgResult = validateImageDataUrl(body.imageData);
    if (imgResult.error) {
      errors.push(imgResult.error);
    } else {
      image = imgResult;
    }
  } else if (requireImage) {
    errors.push('Product image (JPG, PNG, or WebP under 500 KB) is required.');
  }

  if (errors.length > 0) {
    return { errors, data: null };
  }

  return {
    errors: [],
    data: {
      sku,
      name,
      category,
      brand,
      unit_price,
      quantity: quantityRaw,
      reorder_level: reorderRaw,
      supplier,
      warehouse_location,
      status,
      image,
    },
  };
}

module.exports = {
  CATEGORIES,
  STATUSES,
  ALLOWED_IMAGE_MIMES,
  MAX_IMAGE_BYTES,
  detectMagicMime,
  validateImageDataUrl,
  validateProductInput,
};
