# Linux without leaving this computer (ADR 0041). `npm run check:linux` builds these stages and runs them; the
# context it sends holds the versioned files only, never this folder as it is.

# What people download is made in these two, so each is one exact image and not whatever its name brings that day
# (SA-20261224-37). For a newer one: `docker buildx imagetools inspect <name>` gives its digest.
FROM node:24.14.0-bookworm-slim@sha256:d8e448a56fc63242f70026718378bd4b00f8c82e78d20eefb199224a4d8e33d8 AS node

# Ubuntu with Node, a screen that exists only in memory, a window manager, the system's trash and its font.
FROM ubuntu:24.04@sha256:541f4bc68ba6724c7bbf055e3f8e9fd1be134f690a5521a22e7904249ed82f09 AS deps
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
 && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx \
 && apt-get update \
 && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
      ca-certificates git xvfb xauth openbox libglib2.0-bin fonts-ubuntu fontconfig \
      libnss3 libatk-bridge2.0-0t64 libgtk-3-0t64 libgbm1 libasound2t64 \
      binutils fakeroot file rpm xz-utils \
 && rm -rf /var/lib/apt/lists/* \
 && useradd --create-home builder && mkdir /app && chown builder:builder /app
USER builder
WORKDIR /app
COPY --chown=builder:builder package.json package-lock.json .npmrc ./
COPY --chown=builder:builder scripts/check-env.mjs scripts/install-git-hooks.mjs ./scripts/
# Electron downloads its binary the first time it is used; the tests run without a network.
RUN npm ci --no-audit --no-fund && npx --no install-electron

FROM deps AS app
COPY --chown=builder:builder . .

# The E2E suite runs here, against a packaged test build like the one of the `verify` skill (ADR 0035): never published.
FROM app AS e2e
RUN npm run build && npx electron-builder --linux dir --publish never \
      -c.electronFuses.enableNodeCliInspectArguments=true -c.directories.output=release/e2e-test
ENV CV_BUILDER_E2E_EXECUTABLE=/app/release/e2e-test/linux-unpacked/cv-builder

# What people download, one package per stage so both compress at the same time. Same steps as `npm run dist:linux`.
FROM app AS deb
RUN npx electron-vite build --mode release && npx electron-builder --linux deb -c.productName=cv-builder --publish never \
 && node scripts/check-release.mjs

FROM app AS rpm
RUN npx electron-vite build --mode release && npx electron-builder --linux rpm -c.productName=cv-builder --publish never \
 && node scripts/check-release.mjs

FROM scratch AS packages
COPY --from=deb /app/release/*/*.deb /
COPY --from=rpm /app/release/*/*.rpm /

# Computers that never saw the project: no Node, no library but the system's. The package manager must bring the rest,
# so the libraries are checked before the screen is installed (it brings some of the same ones).
FROM ubuntu:24.04 AS ubuntu
COPY docker/linux/installed-app.sh /usr/local/bin/
COPY --from=deb /app/release/*/*.deb /tmp/cv-builder.deb
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends /tmp/cv-builder.deb \
 && bash /usr/local/bin/installed-app.sh libraries
RUN DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends xvfb xauth x11-utils \
 && useradd --create-home person
USER person
CMD ["bash", "/usr/local/bin/installed-app.sh", "opens"]

FROM fedora:43 AS fedora
COPY docker/linux/installed-app.sh /usr/local/bin/
COPY --from=rpm /app/release/*/*.rpm /tmp/cv-builder.rpm
RUN dnf install -y --setopt=install_weak_deps=False /tmp/cv-builder.rpm \
 && bash /usr/local/bin/installed-app.sh libraries
RUN dnf install -y --setopt=install_weak_deps=False xorg-x11-server-Xvfb xorg-x11-xauth xwininfo \
 && useradd --create-home person
USER person
CMD ["bash", "/usr/local/bin/installed-app.sh", "opens"]
