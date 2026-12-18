<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/lib/helpers.php';
require_once dirname(__DIR__) . '/lib/auth.php';

allowMethods(['POST']);
requireAdmin();
authLogout();
respond(200, ['authenticated' => false]);
