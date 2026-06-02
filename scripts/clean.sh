#!/bin/bash
echo "Cleaning project..."

rm -rf node_modules

echo "Installing dependencies..."
pnpm install

echo "Done."
