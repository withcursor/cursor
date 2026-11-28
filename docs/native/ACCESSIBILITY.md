# Native accessibility status: partial

Every interactive control is named through the `control_name` contract, and the shell has a keyboard-only walkthrough covering sidebar, needs-you rows, primary actions, composer, and context tabs. AccessKit is supplied by GPUI, but a live screen-reader pass is `unverified (Linux VM, no assistive-technology session)`. Known partial gaps: virtualized transcript rows need a live focus audit, and computer-frame keyboard focus needs device testing.
