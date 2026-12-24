#!/bin/sh
# یک فایل آزمون
npx esbuild test/$1.test.ts --bundle --platform=node --format=esm --outfile=dist/test/$1.test.mjs --log-level=warning && node --test dist/test/$1.test.mjs | grep -E '^(not )?ok|^#'
