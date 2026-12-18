$(function () {
  var MAX_UPLOAD_BYTES = 480 * 1024; // Target <= 480 KB so server <= 500 KB check always passes
  var ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

  var productsById = {};
  var dataTable = null;
  var activeStatusFilter = 'All';
  var pendingDeleteId = null;
  var processedImageDataUrl = null;
  var isProcessingImage = false;
  var csrfToken = '';

  var imageModal = new bootstrap.Modal(document.getElementById('imageModal'));
  var viewModal = new bootstrap.Modal(document.getElementById('viewModal'));
  var productModal = new bootstrap.Modal(document.getElementById('productModal'));
  var deleteModal = new bootstrap.Modal(document.getElementById('deleteModal'));

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatCurrency(num) {
    var val = Number(num || 0);
    return '$' + val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function statusBadgeClass(status) {
    switch (status) {
      case 'In Stock':
        return 'text-bg-success';
      case 'Low Stock':
        return 'text-bg-warning';
      case 'Out of Stock':
        return 'text-bg-danger';
      case 'Discontinued':
        return 'text-bg-secondary';
      default:
        return 'text-bg-secondary';
    }
  }

  function showPageAlert(message, type) {
    var $alert = $('#pageAlert');
    $alert
      .removeClass('d-none alert-success alert-danger alert-warning alert-info')
      .addClass('alert-' + (type || 'info'))
      .text(message);
  }

  function clearPageAlert() {
    $('#pageAlert').addClass('d-none').text('');
  }

  function handleUnauthorized(xhr) {
    if (xhr && xhr.status === 401) {
      window.location.replace('/login.html');
      return true;
    }
    return false;
  }

  function dataUrlByteLength(dataUrl) {
    var parts = dataUrl.split(',');
    if (parts.length < 2) return 0;
    var b64 = parts[1];
    var padding = 0;
    if (b64.endsWith('==')) padding = 2;
    else if (b64.endsWith('=')) padding = 1;
    return Math.floor((b64.length * 3) / 4) - padding;
  }

  function loadImageFromFile(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function (ev) {
        var img = new Image();
        img.onload = function () {
          resolve(img);
        };
        img.onerror = function () {
          reject(new Error('Could not decode the selected image file.'));
        };
        img.src = ev.target.result;
      };
      reader.onerror = function () {
        reject(new Error('Could not read the selected image file.'));
      };
      reader.readAsDataURL(file);
    });
  }

  async function resizeImageUnder500KB(file) {
    if (ALLOWED_IMAGE_TYPES.indexOf(file.type) === -1) {
      throw new Error('Only JPG, PNG, and WebP images are allowed.');
    }

    var img = await loadImageFromFile(file);
    var canvas = document.createElement('canvas');
    var ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas is unavailable for image resizing.');
    }

    var dimensions = [900, 720, 560, 420, 320];
    var qualities = [0.85, 0.72, 0.58, 0.45, 0.35];

    // Prefer keeping PNG for small PNGs; otherwise WebP/JPEG compresses cleanly under 500 KB
    var targetMime = file.type;

    for (var d = 0; d < dimensions.length; d++) {
      var maxDim = dimensions[d];
      var scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      var w = Math.max(1, Math.round((img.width || 1) * scale));
      var h = Math.max(1, Math.round((img.height || 1) * scale));
      canvas.width = w;
      canvas.height = h;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);

      if (targetMime === 'image/png') {
        var pngUrl = canvas.toDataURL('image/png');
        var pngBytes = dataUrlByteLength(pngUrl);
        if (pngBytes <= MAX_UPLOAD_BYTES) {
          return { dataUrl: pngUrl, bytes: pngBytes, mime: 'image/png', width: w, height: h };
        }
        // Switch to WebP if PNG stays above limit
        targetMime = 'image/webp';
      }

      for (var q = 0; q < qualities.length; q++) {
        var candidateUrl = canvas.toDataURL(targetMime, qualities[q]);
        // Some older canvas implementations fall back to image/png if WebP encoding isn't supported
        if (candidateUrl.indexOf('data:' + targetMime + ';base64,') !== 0) {
          candidateUrl = canvas.toDataURL('image/jpeg', qualities[q]);
        }
        var bytes = dataUrlByteLength(candidateUrl);
        if (bytes <= MAX_UPLOAD_BYTES) {
          var actualMime = candidateUrl.slice(5, candidateUrl.indexOf(';'));
          return { dataUrl: candidateUrl, bytes: bytes, mime: actualMime, width: w, height: h };
        }
      }
    }

    throw new Error('Could not resize image under 500 KB. Please choose a smaller image.');
  }

  function updateSummaryCards(summary) {
    var s = summary || {};
    $('#statTotalProducts').text(Number(s.totalProducts || 0).toLocaleString('en-US'));
    $('#statTotalUnits').text(Number(s.totalUnits || 0).toLocaleString('en-US'));
    $('#statTotalValue').text(formatCurrency(s.totalInventoryValue || 0));
    var alerts = Number(s.lowStockCount || 0) + Number(s.outOfStockCount || 0);
    $('#statAlerts').text(alerts.toLocaleString('en-US'));
  }

  function initDataTable() {
    dataTable = $('#productsTable').DataTable({
      autoWidth: false,
      pageLength: 10,
      lengthMenu: [5, 10, 25, 50],
      order: [[1, 'asc']],
      columnDefs: [
        { targets: [0, 11], orderable: false, searchable: false },
      ],
      language: {
        emptyTable: 'No product records found.',
        search: 'Search:',
      },
    });
  }

  function renderTableRows(products) {
    productsById = {};
    dataTable.clear();

    for (var i = 0; i < products.length; i++) {
      var p = products[i];
      productsById[p.id] = p;

      var thumbHtml =
        '<button type="button" class="btn btn-link p-0 border-0 js-view-image" data-id="' +
        escapeHtml(p.id) +
        '" title="View larger image">' +
        '<img src="' +
        escapeHtml(p.image_url) +
        '" alt="' +
        escapeHtml(p.name) +
        '" width="48" height="48" class="img-thumbnail object-fit-cover">' +
        '</button>';

      var statusHtml =
        '<span class="badge ' + statusBadgeClass(p.status) + '">' + escapeHtml(p.status) + '</span>';

      var actionsHtml =
        '<div class="btn-group btn-group-sm d-print-none" role="group" aria-label="Row Actions">' +
        '<button type="button" class="btn btn-outline-info js-view-btn" data-id="' +
        escapeHtml(p.id) +
        '">View</button>' +
        '<button type="button" class="btn btn-outline-primary js-edit-btn" data-id="' +
        escapeHtml(p.id) +
        '">Edit</button>' +
        '<button type="button" class="btn btn-outline-danger js-delete-btn" data-id="' +
        escapeHtml(p.id) +
        '">Delete</button>' +
        '</div>';

      var rowNode = dataTable.row
        .add([
          thumbHtml,
          escapeHtml(p.sku),
          escapeHtml(p.name),
          escapeHtml(p.category),
          escapeHtml(p.brand),
          escapeHtml(formatCurrency(p.unit_price)),
          escapeHtml(p.quantity),
          escapeHtml(p.reorder_level),
          escapeHtml(p.supplier),
          escapeHtml(p.warehouse_location),
          statusHtml,
          actionsHtml,
        ])
        .node();

      $(rowNode).attr('data-product-id', p.id);
      $(rowNode).find('td').last().addClass('d-print-none');
    }

    dataTable.draw(false);
    applyStatusFilter();
  }

  function applyStatusFilter() {
    if (!dataTable) return;
    if (activeStatusFilter === 'All') {
      dataTable.column(10).search('').draw();
    } else {
      var escaped = activeStatusFilter.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      dataTable.column(10).search('^' + escaped + '$', true, false).draw();
    }
  }

  function loadProducts() {
    return $.ajax({
      url: '/api/products.php',
      method: 'GET',
      dataType: 'json',
    })
      .done(function (res) {
        updateSummaryCards(res.summary);
        renderTableRows(res.products || []);
      })
      .fail(function (xhr) {
        if (handleUnauthorized(xhr)) return;
        var msg = (xhr.responseJSON && xhr.responseJSON.error) || 'Failed to load products.';
        showPageAlert(msg, 'danger');
      });
  }

  function resetProductForm() {
    $('#productForm')[0].reset();
    $('#productId').val('');
    $('#formErrorAlert').addClass('d-none').text('');
    processedImageDataUrl = null;
    isProcessingImage = false;
    $('#imagePreview').attr('src', '').addClass('d-none');
    $('#imageInfo').text('');
  }

  function openAddModal() {
    resetProductForm();
    $('#productModalTitle').text('Add Product');
    $('#saveBtnText').text('Add Product');
    $('#imageRequiredStar').removeClass('d-none');
    $('#imageHelpText').text('Accepted: JPG, PNG, WebP. Automatically resized under 500 KB.');
    productModal.show();
  }

  function openEditModal(product) {
    resetProductForm();
    $('#productModalTitle').text('Edit Product — ' + product.sku);
    $('#saveBtnText').text('Save Changes');
    $('#productId').val(product.id);
    $('#fieldSku').val(product.sku);
    $('#fieldName').val(product.name);
    $('#fieldCategory').val(product.category);
    $('#fieldBrand').val(product.brand);
    $('#fieldPrice').val(Number(product.unit_price).toFixed(2));
    $('#fieldQuantity').val(product.quantity);
    $('#fieldReorder').val(product.reorder_level);
    $('#fieldSupplier').val(product.supplier);
    $('#fieldLocation').val(product.warehouse_location);
    $('#fieldStatus').val(product.status);
    $('#imageRequiredStar').addClass('d-none');
    $('#imageHelpText').text('Leave blank to keep existing image, or choose a new JPG/PNG/WebP image.');
    $('#imagePreview').attr('src', product.image_url).removeClass('d-none');
    $('#imageInfo').text('Current image stored in database.');
    productModal.show();
  }

  function openViewModal(product) {
    $('#viewModalTitle').text(product.name + ' (' + product.sku + ')');
    $('#viewImage').attr('src', product.image_url).attr('alt', product.name);
    $('#viewSku').text(product.sku);
    $('#viewName').text(product.name);
    $('#viewCategory').text(product.category);
    $('#viewBrand').text(product.brand);
    $('#viewPrice').text(formatCurrency(product.unit_price));
    $('#viewQuantity').text(product.quantity);
    $('#viewReorder').text(product.reorder_level);
    $('#viewSupplier').text(product.supplier);
    $('#viewLocation').text(product.warehouse_location);
    $('#viewStatus')
      .empty()
      .append($('<span>').addClass('badge ' + statusBadgeClass(product.status)).text(product.status));
    viewModal.show();
  }

  function openImageModal(product) {
    $('#imageModalTitle').text(product.name);
    $('#imageModalImg').attr('src', product.image_url).attr('alt', product.name);
    $('#imageModalMeta').text('SKU: ' + product.sku + ' | Category: ' + product.category + ' | Status: ' + product.status);
    imageModal.show();
  }

  function openDeleteModal(product) {
    pendingDeleteId = product.id;
    $('#deleteProductLabel').text(product.sku + ' — ' + product.name);
    deleteModal.show();
  }

  function csvCell(value) {
    var s = String(value == null ? '' : value);
    if (/^[=+\-@\t\r]/.test(s)) {
      s = "'" + s;
    }
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function exportFilteredCsv() {
    if (!dataTable) return;
    var rowNodes = dataTable.rows({ search: 'applied' }).nodes().toArray();
    var headers = [
      'SKU',
      'Product Name',
      'Category',
      'Brand',
      'Unit Price',
      'Quantity',
      'Reorder Level',
      'Supplier',
      'Warehouse Location',
      'Status',
    ];
    var lines = [headers.map(csvCell).join(',')];

    for (var i = 0; i < rowNodes.length; i++) {
      var id = Number($(rowNodes[i]).attr('data-product-id'));
      var p = productsById[id];
      if (!p) continue;

      lines.push(
        [
          p.sku,
          p.name,
          p.category,
          p.brand,
          Number(p.unit_price).toFixed(2),
          p.quantity,
          p.reorder_level,
          p.supplier,
          p.warehouse_location,
          p.status,
        ]
          .map(csvCell)
          .join(',')
      );
    }

    var blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = 'products-inventory.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  // Event bindings
  $('#statusFilterGroup').on('click', 'button[data-status]', function () {
    var $btn = $(this);
    activeStatusFilter = $btn.attr('data-status') || 'All';
    $('#statusFilterGroup button')
      .removeClass('btn-primary active')
      .addClass('btn-outline-secondary');
    $btn.removeClass('btn-outline-secondary').addClass('btn-primary active');
    applyStatusFilter();
  });

  $('#addProductBtn').on('click', openAddModal);
  $('#exportCsvBtn').on('click', exportFilteredCsv);
  $('#printBtn').on('click', function () {
    window.print();
  });

  $('#productsTable').on('click', '.js-view-image', function () {
    var id = Number($(this).attr('data-id'));
    if (productsById[id]) openImageModal(productsById[id]);
  });

  $('#productsTable').on('click', '.js-view-btn', function () {
    var id = Number($(this).attr('data-id'));
    if (productsById[id]) openViewModal(productsById[id]);
  });

  $('#productsTable').on('click', '.js-edit-btn', function () {
    var id = Number($(this).attr('data-id'));
    if (productsById[id]) openEditModal(productsById[id]);
  });

  $('#productsTable').on('click', '.js-delete-btn', function () {
    var id = Number($(this).attr('data-id'));
    if (productsById[id]) openDeleteModal(productsById[id]);
  });

  $('#productImageInput').on('change', async function () {
    var file = this.files && this.files[0];
    $('#formErrorAlert').addClass('d-none').text('');
    processedImageDataUrl = null;

    if (!file) {
      return;
    }

    isProcessingImage = true;
    $('#saveProductBtn').prop('disabled', true);
    $('#imageInfo').text('Resizing image in browser...');

    try {
      var result = await resizeImageUnder500KB(file);
      processedImageDataUrl = result.dataUrl;
      $('#imagePreview').attr('src', result.dataUrl).removeClass('d-none');
      var origKb = Math.max(1, Math.round(file.size / 1024));
      var newKb = Math.max(1, Math.round(result.bytes / 1024));
      $('#imageInfo').text(
        'Ready: ' + origKb + ' KB -> ' + newKb + ' KB (' + result.width + 'x' + result.height + ' ' + result.mime + ')'
      );
    } catch (err) {
      processedImageDataUrl = null;
      $('#productImageInput').val('');
      $('#imagePreview').attr('src', '').addClass('d-none');
      $('#imageInfo').text('');
      $('#formErrorAlert').text(err.message || 'Image processing failed.').removeClass('d-none');
    } finally {
      isProcessingImage = false;
      $('#saveProductBtn').prop('disabled', false);
    }
  });

  $('#productForm').on('submit', function (e) {
    e.preventDefault();
    if (isProcessingImage) return;

    var $err = $('#formErrorAlert');
    $err.addClass('d-none').text('');

    var id = $('#productId').val();
    var isEdit = Boolean(id);

    var payload = {
      sku: $.trim($('#fieldSku').val() || ''),
      name: $.trim($('#fieldName').val() || ''),
      category: $('#fieldCategory').val() || '',
      brand: $.trim($('#fieldBrand').val() || ''),
      unit_price: $('#fieldPrice').val(),
      quantity: $('#fieldQuantity').val(),
      reorder_level: $('#fieldReorder').val(),
      supplier: $.trim($('#fieldSupplier').val() || ''),
      warehouse_location: $.trim($('#fieldLocation').val() || ''),
      status: $('#fieldStatus').val() || '',
    };

    if (processedImageDataUrl) {
      payload.imageData = processedImageDataUrl;
    } else if (!isEdit) {
      $err.text('Please select a JPG, PNG, or WebP product image.').removeClass('d-none');
      return;
    }

    $('#saveProductBtn').prop('disabled', true);
    $('#saveSpinner').removeClass('d-none');

    $.ajax({
      url: '/api/products.php',
      method: isEdit ? 'PUT' : 'POST',
      contentType: 'application/json',
      dataType: 'json',
      headers: { 'X-CSRF-Token': csrfToken },
      data: JSON.stringify(isEdit ? $.extend({ id: Number(id) }, payload) : payload),
    })
      .done(function () {
        productModal.hide();
        showPageAlert(isEdit ? 'Product updated successfully.' : 'Product added successfully.', 'success');
        loadProducts();
      })
      .fail(function (xhr) {
        if (handleUnauthorized(xhr)) return;
        var msg = (xhr.responseJSON && xhr.responseJSON.error) || 'Failed to save product.';
        $err.text(msg).removeClass('d-none');
      })
      .always(function () {
        $('#saveProductBtn').prop('disabled', false);
        $('#saveSpinner').addClass('d-none');
      });
  });

  $('#confirmDeleteBtn').on('click', function () {
    if (!pendingDeleteId) return;
    var targetId = pendingDeleteId;

    $('#confirmDeleteBtn').prop('disabled', true);
    $('#deleteSpinner').removeClass('d-none');

    $.ajax({
      url: '/api/products.php?id=' + encodeURIComponent(targetId),
      method: 'DELETE',
      dataType: 'json',
      headers: { 'X-CSRF-Token': csrfToken },
    })
      .done(function () {
        deleteModal.hide();
        pendingDeleteId = null;
        showPageAlert('Product deleted successfully.', 'success');
        loadProducts();
      })
      .fail(function (xhr) {
        if (handleUnauthorized(xhr)) return;
        deleteModal.hide();
        var msg = (xhr.responseJSON && xhr.responseJSON.error) || 'Failed to delete product.';
        showPageAlert(msg, 'danger');
      })
      .always(function () {
        $('#confirmDeleteBtn').prop('disabled', false);
        $('#deleteSpinner').addClass('d-none');
      });
  });

  $('#logoutBtn').on('click', function () {
    $.ajax({
      url: '/api/logout.php',
      method: 'POST',
      dataType: 'json',
      headers: { 'X-CSRF-Token': csrfToken },
    }).always(function () {
      window.location.replace('/login.html');
    });
  });

  // Bootstrap app after verifying session
  $.ajax({
    url: '/api/session.php',
    method: 'GET',
    dataType: 'json',
  })
    .done(function (res) {
      if (!res || !res.authenticated) {
        window.location.replace('/login.html');
        return;
      }
      csrfToken = res.csrf_token || '';
      var user = res.user || {};
      var label = user.fullName ? user.fullName + ' (' + user.username + ')' : user.username || 'Admin';
      $('#currentUserBadge').text(label);
      $('#authLoading').addClass('d-none');
      $('#appShell').removeClass('d-none');
      clearPageAlert();
      initDataTable();
      loadProducts();
    })
    .fail(function () {
      window.location.replace('/login.html');
    });
});
