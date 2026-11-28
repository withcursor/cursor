FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends chromium xvfb x11-utils ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g @playwright/mcp@0.0.67 \
  && npm cache clean --force \
  && mkdir -p /home/node/.flotilla-profile \
  && chown -R node:node /home/node
USER node
ENV DISPLAY=:99
CMD ["sh", "-c", "Xvfb :99 -screen 0 1280x800x24 >/tmp/xvfb.log 2>&1 & until xdpyinfo -display :99 >/dev/null 2>&1; do sleep 0.1; done; exec chromium --headful --no-sandbox --disable-dev-shm-usage --remote-debugging-address=127.0.0.1 --remote-debugging-port=9222 --user-data-dir=/home/node/.flotilla-profile about:blank"]
