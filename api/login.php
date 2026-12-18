<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/lib/helpers.php';
require_once dirname(__DIR__) . '/lib/auth.php';

allowMethods(['POST']);
$config = authConfig();
$body = requestBody(16384);
$username = is_string($body['username'] ?? null) ? trim($body['username']) : '';
$password = is_string($body['password'] ?? null) ? $body['password'] : '';
if ($username === '' || $password === '' || strlen($username) > 80 || strlen($password) > 200) {
    respond(400, ['error' => 'Username and password are required.']);
}

$userMatches = hash_equals(hash('sha256', $config['username']), hash('sha256', $username));
$passwordMatches = hash_equals(hash('sha256', $config['password']), hash('sha256', $password));
if (!$userMatches || !$passwordMatches) {
    usleep(300000);
    respond(401, ['error' => 'Invalid username or password.']);
}

$session = authLogin($config['username']);
respond(200, [
    'authenticated' => true,
    'user' => [
        'username' => $config['username'],
    ],
    'csrf_token' => $session['csrf'],
]);
