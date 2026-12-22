#!/bin/zsh
cd "${0:A:h}" || exit 1
"$HOME/Library/Application Support/YC Office Bridge/node" --experimental-strip-types bridge/setup/install.mjs remove
