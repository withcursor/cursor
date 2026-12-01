# setup-03 prebuilt images

## What changed
Added `.github/workflows/images.yml`, manual/`v*` tag only, building `deploy/server.Dockerfile` and `deploy/thread.Dockerfile` for `linux/amd64,linux/arm64` with buildx/QEMU, GHA cache, OCI source labels, GHCR login through `GITHUB_TOKEN`, and `main`/git-tag/short-SHA tags. Compose now defaults server/gate/thread to GHCR images while retaining `build:` fallback and allows `FLOTILLA_SERVER_IMAGE`/`FLOTILLA_THREAD_IMAGE` overrides. Added `flotilla-images.env` with only `FLOTILLA_TAG=main`.

The workflow was not run. No image was published. **measured**

## Verification

```text
$ docker run --rm -v "$PWD":/repo -w /repo rhysd/actionlint
actionlint_exit=0
```

`docker compose --env-file flotilla-images.env config` exited 0 and rendered:

```text
image: ghcr.io/flotilla-ai/flotilla-server:main
FLOTILLA_THREAD_IMAGE: ghcr.io/flotilla-ai/flotilla-thread:main
image: ghcr.io/flotilla-ai/flotilla-thread:main
host_ip: 127.0.0.1
```

With overrides set, the same config rendered `localhost:5000/flotilla-server:main` and `localhost:5000/flotilla-thread:main` in the expected server, gate, thread-image and server-environment positions. **measured**

Non-workflow compose/config diff: 9 tracked changed lines; workflow is 51 lines. **measured**

## Unverified
Real GHCR pull speed, multi-arch build success/time, package visibility, and whether the workflow's `GITHUB_TOKEN` can publish under `flotilla-ai` before the packages exist. **unverified**
