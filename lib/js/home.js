$(function () {
  var products = [];

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function statusClass(status) {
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

  function formatCurrency(value) {
    return '$' + Number(value || 0).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  function renderProducts() {
    var search = String($('#searchProducts').val() || '').trim().toLowerCase();
    var status = $('#filterStatus').val();
    var visible = products.filter(function (product) {
      var matchesStatus = status === 'All' || product.status === status;
      var searchable = [
        product.sku,
        product.name,
        product.category,
        product.brand,
        product.supplier,
        product.warehouse_location,
        product.status,
      ].join(' ').toLowerCase();
      return matchesStatus && searchable.indexOf(search) !== -1;
    });

    if (visible.length === 0) {
      $('#productsBody').html(
        '<tr><td colspan="11" class="text-center text-body-secondary py-4">No matching product records.</td></tr>'
      );
      $('#recordCount').text('Showing 0 of ' + products.length + ' products.');
      return;
    }

    var rows = visible.map(function (product) {
      return '<tr>' +
        '<td><img src="' + escapeHtml(product.image_url) + '" alt="' + escapeHtml(product.name) +
          '" width="48" height="48" class="img-thumbnail object-fit-cover"></td>' +
        '<td>' + escapeHtml(product.sku) + '</td>' +
        '<td class="fw-semibold">' + escapeHtml(product.name) + '</td>' +
        '<td>' + escapeHtml(product.category) + '</td>' +
        '<td>' + escapeHtml(product.brand) + '</td>' +
        '<td class="text-nowrap">' + escapeHtml(formatCurrency(product.unit_price)) + '</td>' +
        '<td>' + escapeHtml(product.quantity) + '</td>' +
        '<td>' + escapeHtml(product.reorder_level) + '</td>' +
        '<td>' + escapeHtml(product.supplier) + '</td>' +
        '<td>' + escapeHtml(product.warehouse_location) + '</td>' +
        '<td><span class="badge ' + statusClass(product.status) + '">' +
          escapeHtml(product.status) + '</span></td>' +
        '</tr>';
    });

    $('#productsBody').html(rows.join(''));
    $('#recordCount').text('Showing ' + visible.length + ' of ' + products.length + ' products.');
  }

  $('#searchProducts, #filterStatus').on('input change', renderProducts);

  $.ajax({
    url: '/api/products.php',
    method: 'GET',
    dataType: 'json',
  }).done(function (response) {
    products = response.products || [];
    var summary = response.summary || {};
    $('#totalProducts').text(Number(summary.totalProducts || 0).toLocaleString('en-US'));
    $('#totalUnits').text(Number(summary.totalUnits || 0).toLocaleString('en-US'));
    $('#stockAlerts').text(
      (Number(summary.lowStockCount || 0) + Number(summary.outOfStockCount || 0)).toLocaleString('en-US')
    );
    renderProducts();
  }).fail(function () {
    $('#productsBody').html(
      '<tr><td colspan="11" class="text-center text-danger py-4">Inventory could not be loaded. Please try again later.</td></tr>'
    );
    $('#loadError').text('Could not load the product records. Please check the database connection and try again.')
      .removeClass('d-none');
  });
});
