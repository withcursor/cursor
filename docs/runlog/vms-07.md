# vms-07 guest image runlog

Measured: golden non-root docker isolated computer image, Lima cloud-init fixture, typed argv guest-exec protocol, key material represented only as public key plus fingerprint, and `/home/agent` data layout.

Unverified: image build and live guest boot (no live Docker/Lima guest booted). Commands: `docker build -f deploy/computer-isolated.Dockerfile -t flotilla-computer-isolated:dev .` and `limactl create --name=flotilla-guest-test deploy/guest/lima-cloud-init.yaml`.
