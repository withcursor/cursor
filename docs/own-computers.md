# Own computers (optional)

Own computers are isolated Linux environments for Captains. The feature is off by default; when off, Flotilla uses the existing thread machine path with zero behavioral change.

Enable isolation in Settings → Compute, choose docker-isolated or Lima, and assign vCPU/RAM/disk within host capacity. Destroy and recreate are risky lifecycle actions and require approval cards first.

Data disks are intended to survive sleep/wake and recreate. Live browser login persistence still requires real backend validation on the operator's machine.
