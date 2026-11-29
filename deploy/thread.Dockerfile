FROM node:22-bookworm-slim
ARG GH_VERSION=2.65.0
ARG KUBECTL_VERSION=v1.31.4
ARG NVM_VERSION=v0.40.3
ARG COMPOSE_VERSION=v2.32.4
ARG TARGETARCH=amd64
RUN apt-get update && apt-get install -y --no-install-recommends \
    git python3 python3-pip ca-certificates util-linux wget curl bash \
    golang-go rustc cargo openjdk-17-jdk-headless ruby-full \
    docker.io uidmap rootlesskit fuse-overlayfs slirp4netns \
    postgresql-client default-mysql-client redis-tools \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g @anthropic-ai/claude-code@2.1.332 @openai/codex@0.172.0 \
  && npm cache clean --force \
  && mkdir -p /opt/flotilla/bin /opt/flotilla/nvm /workspace /run/flotilla \
  && chmod 1777 /run/flotilla \
  && chown -R node:node /workspace /home/node \
  && echo node:100000:65536 >> /etc/subuid \
  && echo node:100000:65536 >> /etc/subgid
RUN case "$TARGETARCH" in amd64) COMPOSE_ARCH=x86_64 ;; arm64) COMPOSE_ARCH=aarch64 ;; *) echo "unsupported TARGETARCH=$TARGETARCH" >&2; exit 1 ;; esac \
  && cd /tmp \
  && curl -fsSLo kubectl "https://dl.k8s.io/release/${KUBECTL_VERSION}/bin/linux/${TARGETARCH}/kubectl" \
  && curl -fsSLo kubectl.sha256 "https://dl.k8s.io/release/${KUBECTL_VERSION}/bin/linux/${TARGETARCH}/kubectl.sha256" \
  && echo "$(cat kubectl.sha256)  kubectl" | sha256sum -c - \
  && install -m 755 kubectl /usr/local/bin/kubectl \
  && curl -fsSLo "gh_${GH_VERSION}_linux_${TARGETARCH}.tar.gz" "https://github.com/cli/cli/releases/download/v${GH_VERSION}/gh_${GH_VERSION}_linux_${TARGETARCH}.tar.gz" \
  && curl -fsSLo gh-checksums.txt "https://github.com/cli/cli/releases/download/v${GH_VERSION}/gh_${GH_VERSION}_checksums.txt" \
  && grep "gh_${GH_VERSION}_linux_${TARGETARCH}.tar.gz" gh-checksums.txt | sha256sum -c - \
  && tar -xzf "gh_${GH_VERSION}_linux_${TARGETARCH}.tar.gz" --strip-components=2 "gh_${GH_VERSION}_linux_${TARGETARCH}/bin/gh" \
  && install -m 755 gh /usr/local/bin/gh \
  && curl -fsSLo docker-compose-linux-${COMPOSE_ARCH} "https://github.com/docker/compose/releases/download/${COMPOSE_VERSION}/docker-compose-linux-${COMPOSE_ARCH}" \
  && curl -fsSLo compose-checksums.txt "https://github.com/docker/compose/releases/download/${COMPOSE_VERSION}/checksums.txt" \
  && grep "docker-compose-linux-${COMPOSE_ARCH}" compose-checksums.txt | sha256sum -c - \
  && mkdir -p /usr/local/lib/docker/cli-plugins \
  && install -m 755 docker-compose-linux-${COMPOSE_ARCH} /usr/local/lib/docker/cli-plugins/docker-compose \
  && curl -fsSLo /opt/flotilla/nvm/nvm.sh "https://raw.githubusercontent.com/nvm-sh/nvm/${NVM_VERSION}/nvm.sh" \
  && chmod 644 /opt/flotilla/nvm/nvm.sh \
  && rm -rf /tmp/kubectl* /tmp/gh* /tmp/docker-compose-linux-${COMPOSE_ARCH} /tmp/compose-checksums.txt
COPY deploy/flotilla-exec /opt/flotilla/bin/flotilla-exec
COPY apps/server/src/thread-image/thread-init /opt/flotilla/bin/thread-init
COPY apps/server/src/thread-image/flotilla-bash-env /opt/flotilla/bin/flotilla-bash-env
COPY packages/adapters/fake/bin /app/packages/adapters/fake/bin
COPY packages/adapters/fake/fixtures /app/packages/adapters/fake/fixtures
RUN chmod 755 /opt/flotilla/bin/flotilla-exec /opt/flotilla/bin/thread-init /opt/flotilla/bin/flotilla-bash-env
ENV BASH_ENV=/opt/flotilla/bin/flotilla-bash-env DOCKER_HOST=unix:///run/flotilla/docker.sock
ENTRYPOINT ["/opt/flotilla/bin/thread-init"]
USER node
WORKDIR /workspace
CMD ["sleep", "infinity"]
