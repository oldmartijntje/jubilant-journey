<?php
// The web page. Serve it with:  php -S 127.0.0.1:8080 -t projects/sock-interview
// Or print it:                  php projects/sock-interview/index.php
declare(strict_types=1);
require __DIR__ . '/lib.php';
echo page(loading_lines(__DIR__ . '/loading.txt'), interview());
