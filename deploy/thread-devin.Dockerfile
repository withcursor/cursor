ARG BASE=flotilla-thread:dev
FROM ${BASE}
USER root
RUN npm install -g devin@3000.15.14 && npm cache clean --force
USER node
