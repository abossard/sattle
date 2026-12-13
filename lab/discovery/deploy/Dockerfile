FROM mcr.microsoft.com/dotnet/sdk:11.0.101@sha256:332230a1663d9c7923d8d882c5e8829be99788abc75bd79bb1ef8ecfa1a2e1f7 AS build
WORKDIR /src
COPY engine/global.json engine/Directory.Build.props ./
COPY engine/src/Sattle.Cli/*.cs engine/src/Sattle.Cli/*.csproj src/Sattle.Cli/
COPY engine/src/Sattle.Core/*.cs engine/src/Sattle.Core/*.csproj src/Sattle.Core/
COPY engine/src/Sattle.Gkql/*.cs engine/src/Sattle.Gkql/*.csproj src/Sattle.Gkql/
COPY engine/src/Sattle.Language/*.cs engine/src/Sattle.Language/*.csproj src/Sattle.Language/
COPY engine/src/Sattle.Runtime/*.cs engine/src/Sattle.Runtime/*.csproj src/Sattle.Runtime/
RUN dotnet publish src/Sattle.Cli -c Release -o /release
COPY lab/discovery/definitions/*.gkql.json /release/definitions/
RUN dotnet /release/sattle.dll check --plan --defs /release/definitions --space discovery

FROM mcr.microsoft.com/dotnet/aspnet:11.0.1@sha256:00a6b8139c9ac05758bf489c7b7514dd1dc72ad3ff101854f0aef8acf142b827 AS engine
WORKDIR /app
COPY --from=build /release ./
USER 10001:10001

FROM docker.io/library/node:26.15.0-bookworm@sha256:0c72a56e364b423e92812b4a5c725995ac7585e27838124a35e6623afc7ba200 AS node
RUN test "$(node -p process.arch)" = x64

FROM node AS canvas
WORKDIR /app/canvas
COPY canvas/package.json canvas/package-lock.json ./
RUN sed -i 's|https://ms-feed-25.pkgs.visualstudio.com/1es-public/_packaging/npm-public/npm/registry/|https://registry.npmjs.org/|g' package-lock.json && npm ci --ignore-scripts --no-audit --no-fund
COPY canvas/index.html canvas/tsconfig.json canvas/vite.config.ts canvas/connections.json ./
COPY brainstorm/contracts/schemas/GraphPatch.schema.json /app/brainstorm/contracts/schemas/
COPY brainstorm/contracts/schemas/GraphDescriptor.schema.json /app/brainstorm/contracts/schemas/
COPY brainstorm/contracts/schemas/OntologyDefinition.schema.json /app/brainstorm/contracts/schemas/
COPY brainstorm/contracts/schemas/ProjectionDefinition.schema.json /app/brainstorm/contracts/schemas/
COPY brainstorm/contracts/schemas/GraphSpaceDefinition.schema.json /app/brainstorm/contracts/schemas/
COPY canvas/src src
COPY canvas/scripts/local-evidence.mjs scripts/
RUN VITE_CANVAS_EXAMPLES=off ./node_modules/.bin/vite build
COPY lab/discovery/deploy/preview.mjs /app/lab/discovery/deploy/preview.mjs
RUN node --input-type=module -e 'import "../lab/discovery/deploy/preview.mjs"'
USER 10001:10001

FROM node AS tools
ADD --checksum=sha256:ce77dd448bc306a1dee7b5913fa805b2dd1d6039340b8032b17be1b1c0c79f4d https://dl.k8s.io/release/v1.36.8/bin/linux/amd64/kubectl /tmp/kubectl
ADD --checksum=sha256:d69b44afe87cb66d10c6e45b03c0c8e2996d78f1c41b7b968d7d96c03ea4b12f https://github.com/cilium/hubble/releases/download/v1.20.5/hubble-linux-amd64.tar.gz /tmp/hubble.tar.gz
RUN tar -xzf /tmp/hubble.tar.gz -C /tmp hubble && chmod 0555 /tmp/kubectl /tmp/hubble

FROM node AS collector
WORKDIR /app/lab/capture
COPY --from=tools /tmp/kubectl /tmp/hubble /usr/local/bin/
COPY lab/capture/package.json lab/capture/package-lock.json ./
RUN sed -i 's|https://ms-feed-25.pkgs.visualstudio.com/1es-public/_packaging/npm-public/npm/registry/|https://registry.npmjs.org/|g' package-lock.json && npm ci --ignore-scripts --omit=dev --no-audit --no-fund
COPY lab/capture/lib/envelope.mjs lab/capture/lib/watch.mjs lab/capture/lib/supervise.mjs lib/
COPY lab/discovery/convert.mjs /app/lab/discovery/convert.mjs
COPY lab/discovery/azure/convert.mjs /app/lab/discovery/azure/convert.mjs
COPY lab/discovery/deploy/observe.mjs /app/lab/discovery/deploy/observe.mjs
RUN command -v bash && command -v tail && node --check ../discovery/deploy/observe.mjs
RUN node --input-type=module -e 'import "../discovery/convert.mjs"; import "../discovery/azure/convert.mjs"; import { WorkloadIdentityCredential } from "@azure/identity"; import { EventHubConsumerClient } from "@azure/event-hubs"'
USER 10001:10001
