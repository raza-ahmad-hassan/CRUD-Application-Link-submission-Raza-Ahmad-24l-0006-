<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/lib/helpers.php';
require_once dirname(__DIR__) . '/lib/auth.php';

allowMethods(['GET']);
$session = authSession();
if ($session === null) {
    respond(200, ['authenticated' => false]);
}

respond(200, [
    'authenticated' => true,
    'user' => [
        'username' => $session['username'],
    ],
    'csrf_token' => $session['csrf'],
]);
