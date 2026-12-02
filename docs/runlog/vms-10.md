# vms-10 compute UI runlog

Implemented measured: compute settings API/service, capacity allocated/free shape, per-Captain allocation rows with honest unknown state, resource validation through kernel guard, lifecycle actions through ComputeDriver, approval gate for destroy/recreate, and Settings → Compute UI controls.

Unverified: live backend lifecycle and browser screenshots in this unattended VM; no real VM boot or Tailscale/vendor login was attempted. UI screenshot command: run the web app locally, open `#/settings/compute`, and capture the page after signing in.
