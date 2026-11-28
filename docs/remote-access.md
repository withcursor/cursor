# Remote access to Own computers

Flotilla does not install or log in to Tailscale. Choose one remote-access model explicitly.

## Tailscale serve (recommended)

Install Tailscale using your OS documentation, log in as the machine owner, then expose only the tailnet:

```sh
tailscale serve --bg --https=443 http://127.0.0.1:8080
```

Do not enable Funnel unless you intentionally want public exposure. `tailscale serve` does not close an existing direct host port: bind the UI to localhost (for example `127.0.0.1:8080:8080` rather than a public `8080:8080` mapping) before relying on tailnet-only access. `flotilla doctor` treats public UI binds and Funnel-style exposure as unsafe findings.

## Tailscale SSH

On the computer host, enable Tailscale SSH after Tailscale is already authenticated:

```sh
tailscale up --ssh
```

Then connect from another tailnet machine with normal SSH syntax. Flotilla computer shells use the local ComputeDriver transport first; Tailscale SSH is an operator recovery path, not a requirement.

## Headscale

Headscale users follow the same pattern after enrolling the machine in their Headscale tailnet. Keep the Flotilla UI bound to localhost or serve it only on the tailnet.

## Plain SSH

Plain SSH remains supported for operators who do not use a mesh network. Use key authentication, disable password authentication, and keep hostd on its local Unix socket.
