FROM node:22-slim AS build
WORKDIR /love
COPY . .
RUN npm ci && npm run build

# The build is one file and the web app, so the final image needs no packages.
FROM node:22-slim
WORKDIR /love
COPY --from=build /love/dist .
ENV HOST=0.0.0.0
EXPOSE 8080
USER node
CMD ["node", "--enable-source-maps", "server.cjs"]
