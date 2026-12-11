FROM dhi.io/node:26-alpine-dev@sha256:e6dc88b47aa160ead48c1c0cf4975a03bc7b83dd38ca443603c9fd17f28f3d86 AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

FROM dhi.io/nginx:1-alpine@sha256:e1586fdd418c95641ae5d436b44b5bbe7a1b7976f0f0f2682dc9f304d545dace AS runtime
WORKDIR /usr/share/nginx/html

COPY --chown=65532:65532 --from=build /app/dist ./
COPY --from=legal /LICENSE /NOTICE /usr/share/licenses/EduLog/
COPY --chmod=755 nginx/docker-entrypoint.d/05-edulog-runtime.envsh /docker-entrypoint.d/05-edulog-runtime.envsh

EXPOSE 4173 4174

ENTRYPOINT ["/docker-entrypoint.d/05-edulog-runtime.envsh"]
CMD ["nginx", "-g", "daemon off;"]
