#!/bin/sh
# Build the game's Docker image and push it. The image name is DEPLOY_IMAGE in .env, e.g.
#   DEPLOY_IMAGE=registry.example.com/my-game:latest
# Then on the server: docker pull "$DEPLOY_IMAGE" && docker rm -f my-game &&
#   docker run -d --name my-game -p 8080:80 --restart unless-stopped "$DEPLOY_IMAGE"
# (Static hosting instead: `npm run build` and upload dist/: it uses relative paths, so any folder works.)
set -eu
cd "$(dirname "$0")/.."
[ -f .env ] && . ./.env
: "${DEPLOY_IMAGE:?Set DEPLOY_IMAGE in .env}"
npm run typecheck && npm run validate
docker build -t "$DEPLOY_IMAGE" .
docker push "$DEPLOY_IMAGE"
echo "Pushed $DEPLOY_IMAGE"
