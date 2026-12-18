$(function () {
  var $form = $('#loginForm');
  var $error = $('#loginError');
  var $submitBtn = $('#loginSubmitBtn');
  var $spinner = $('#loginSpinner');
  var $btnText = $('#loginBtnText');

  function showError(msg) {
    $error.text(msg || 'Sign in failed.').removeClass('d-none');
  }

  function setLoading(loading) {
    $submitBtn.prop('disabled', loading);
    $spinner.toggleClass('d-none', !loading);
    $btnText.text(loading ? 'Signing in...' : 'Sign In');
  }

  $.ajax({
    url: '/api/session.php',
    method: 'GET',
    dataType: 'json',
  }).done(function (res) {
    if (res && res.authenticated) {
      window.location.replace('/dashboard.html');
    }
  });

  $form.on('submit', function (e) {
    e.preventDefault();
    $error.addClass('d-none').text('');

    var username = $.trim($('#username').val() || '');
    var password = $('#password').val() || '';

    if (!username || !password) {
      showError('Please enter both username and password.');
      return;
    }

    setLoading(true);
    $.ajax({
      url: '/api/login.php',
      method: 'POST',
      contentType: 'application/json',
      dataType: 'json',
      data: JSON.stringify({ username: username, password: password }),
    })
      .done(function () {
        window.location.replace('/dashboard.html');
      })
      .fail(function (xhr) {
        var msg = 'Invalid username or password.';
        if (xhr.responseJSON && xhr.responseJSON.error) {
          msg = xhr.responseJSON.error;
        }
        showError(msg);
        setLoading(false);
      });
  });
});
