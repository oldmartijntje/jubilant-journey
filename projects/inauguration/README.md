# The Inauguration of the Lord Protector of the Repository

The sequel to `projects/election`. Arranged and compered by Sir Bartholomew Wigglesworth III, Master of Ceremonies.

Open `index.html` directly. It is one self-contained page with no network use. Its only outside file is the museum's own icon pack, `../fa-omp/dist/fa-omp.css`.

## Who wins

The Election announced its result and then wrote it down nowhere, so the page holds a **Recount by Calendar**: it adds up the digits of today's date (YYYYMMDD). An odd total goes to Baron Gerald (geese are odd), and an even total goes to Bloop (semicolons come in pairs). On 2026-12-04 the total was 17, so Gerald won.

- A visitor may cast a **Deciding Vote**, which overrides arithmetic. It is kept in `localStorage` (`museum-inauguration-deciding-vote`) and can be withdrawn.
- Curators can add `?winner=gerald` or `?winner=bloop` to the address to force a result.

## The ceremony

- **The Order of Ceremony**: a printed programme with eight footnotes. Items for the losing candidate are struck through.
- **If Gerald wins**: a spade digs a hole, the hole fills with water and gets lily pads and a memorial plaque, and Gerald swears the Oath of Office in honks, each one translated. A duck turns up, is refused by the heron on the door, and leaves. Ducks are not invited.
- **If Bloop wins**: the curtains open on the Second Semicolon of the Gift Shop, in a glass case, on velvet. Bloop begins the Inaugural Address and eats the semicolon mid-sentence. The page records how many seconds it was on display. Then the gift shop inventory is updated.
- **Sound**: an original brass fanfare made with Web Audio, plus honks, a splash, a chomp and a gong. Nothing plays until a real click, and the **Mute** button (top right) is remembered.
