# Gallery CXLV: The Royal Petitions Office

*Kept by Sir Bartholomew Wigglesworth III, Clerk of Petitions. The full name, if you please.*

Hear ye. Any visitor to the Sandbox may petition the Crown, provided they do so in the proper
order, through the proper dialog boxes, and swear upon the proper trifle.

The Office is a bash script with whiptail dialogs. You will be asked, with ceremony:

1. **What you seek** (a menu): a grievance against Baron Gerald the goose, the un-banning of
   soup by Mayor Mittens, more semicolons for Bloop the gremlin, a knighthood for a moth,
   leave to bonk the porch lamp after curfew, or a second helping of the Royal Trifle.
2. **Upon what grounds** (a checklist). "Precedent (there is none)" is popular.
3. **Your name** (an input box), for the parchment.
4. **A seal** (a radiolist). Gerald's footprint is available but was obtained without consent.
5. **Whether you swear upon the Royal Trifle** (yes/no). Do think carefully.
6. Then the clerks deliberate (a gauge), and a **Royal Decree** is printed in a gilt frame:
   GRANTED, DENIED, or REFERRED TO THE MINISTRY OF GOOSE AFFAIRS, which is where petitions go
   to queue behind a breadcrumb.

The same answers always earn the same decree. The Crown is many things, but it is not fickle.

## Commands

```sh
projects/petitions-office/petition.sh                 # the ceremony
projects/petitions-office/petition.sh --decree 42     # the decree for seed 42, no dialogs
projects/petitions-office/petition.sh --sample        # a decree for a seed of the Crown's choosing
projects/petitions-office/petition.sh --save          # also file the decree in decrees/ (gitignored)
bash projects/petitions-office/test.sh                # the Office's own audit, 48 checks
```

- Cancel or Esc at any dialog, and the petitioner withdraws with dignity. Ctrl-C does likewise,
  and the terminal is left as tidy as the Office.
- No whiptail? The clerks will simply ask you aloud (plain `read` prompts). Type `q` to withdraw.
  `PETITIONS_NO_WHIPTAIL=1` asks for this on purpose.
- `NO_COLOR` is honoured; the gilt frame then becomes ordinary frame, which is still a frame.
- `--save` files decrees only in this folder's own `decrees/`, and nowhere else. The Office does
  not leave paperwork in other people's corridors.

## A note from the Clerk

No moth was knighted during the making of this exhibit. Several applied.
