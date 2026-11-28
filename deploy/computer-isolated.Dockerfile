FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends chromium xvfb x11-utils ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g @playwright/mcp@0.0.67 \
  && npm cache clean --force \
  && useradd --create-home --uid 1001 --shell /bin/sh agent \
  && mkdir -p /home/agent/.flotilla-profile /home/agent/workspaces \
  && chown -R agent:agent /home/agent
USER agent
ENV DISPLAY=:99
CMD ["sh", "-c", "rm -f /tmp/.X11-unix/X99 /tmp/.X99-lock; Xvfb :99 -screen 0 1280x800x24 >/tmp/xvfb.log 2>&1 & for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do xdpyinfo -display :99 >/dev/null 2>&1 && break; sleep 0.1; done; xdpyinfo -display :99 >/dev/null 2>&1 || exit 1; exec chromium --headful --no-sandbox --disable-dev-shm-usage --remote-debugging-address=0.0.0.0 --remote-debugging-port=9222 --user-data-dir=/home/agent/.flotilla-profile about:blank"]
