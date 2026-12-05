# The Residents' Complaints Desk

*Staffed by Flutter (moth, mildly concussed). Please queue in an orderly flutter.*

Has a goose stood on your sandwich? Did a gremlin eat your semicolons? Has a ghost
apologised at you for forty minutes? File a complaint and the resident will write back
**in person**, in their own voice, right there on the issue. *bonk.* Sorry, lamp.

## How to file a complaint

1. Go to **Issues → New issue → File a complaint with a resident**.
2. Pick the resident, describe the incident, choose a severity (mild tut ... HONK),
   and, for everyone's safety, tick **"I have not offered Bloop any kale"**.
3. Submit. Within a minute or so a GitHub Action (`.github/workflows/complaints-desk.yml`)
   posts the resident's reply and labels the issue `resident: <name>`.

Replies depend on the resident, the severity and keywords in your complaint (soup, kale,
semicolon, lamp, noise, honk), and they're chosen deterministically from the issue number.
Each one ends with a signature and a complaint reference like `CMP-0007-GER-4244`.

## Sample reply (Gerald, severity HONK)

> Gerald here. I have reviewed your grievance and I have chosen violence (paperwork).
>
> > Gerald honked at my soup and then stood on it.
>
> HONK severity. Finally, someone who speaks the language. HONK HONK.
>
> You said honk. I said honk. We are now legally bonded.
>
> There is no goose in the soup. Please stop asking. There never was.
>
> Please collect your hat from the pond.
>
> HONK,<br>Gerald<br>Goose, Head of Security (self-appointed)

## Safety (the boring bit, but important)

- Complaints are written by strangers, so `desk.py` reads them from `$GITHUB_EVENT_PATH`
  as **data only**. They never go into a shell, never get `eval`ed, and the workflow never
  interpolates `${{ github.event.issue.* }}` into a `run:` script.
- Only a single-line excerpt of up to 140 chars is quoted back, and every `@` becomes `@`+zero-width-space
  so the desk never pings anyone.
- It only replies to newly `opened` issues with the `complaint` label, and stays quiet if
  `github-actions[bot]` has already commented.
- Label failures (404/422) are shrugged off.

## Running it locally

```sh
python3 projects/complaints-desk/desk.py --dry-run projects/complaints-desk/fixtures/gerald.json
python3 -m unittest discover projects/complaints-desk
```

Standard library only. Dry-run never touches the network; the tests mock every call.
