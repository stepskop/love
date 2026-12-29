# What it builds runs on every kind of processor, so this part never has to imitate another one.
FROM --platform=$BUILDPLATFORM node:24-slim AS build
WORKDIR /love
COPY . .
# Corepack gets the pnpm that package.json names.
RUN corepack enable && pnpm install --frozen-lockfile && pnpm run build

# The build is one file and the web app, so the final image needs no packages.
FROM node:24-slim
WORKDIR /love
COPY --from=build /love/dist .
ENV HOST=0.0.0.0
EXPOSE 8080
# A new volume takes the owner of this folder.
RUN mkdir /keys && chown node:node /keys
USER node
CMD ["node", "--enable-source-maps", "server.cjs"]
