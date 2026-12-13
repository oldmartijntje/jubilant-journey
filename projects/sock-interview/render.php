<?php
// The whole thing as plain text, for a terminal (and the workflow's run summary):
//   php projects/sock-interview/render.php
declare(strict_types=1);
require __DIR__ . '/lib.php';
echo text_version(loading_lines(__DIR__ . '/loading.txt'), interview());
