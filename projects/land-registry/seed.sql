-- =====================================================================
--  THE WIGGLESWORTH LAND REGISTRY: SEED OF RECORD
--  The property history of the Sandbox Museum of Questionable Software,
--  as entered in the Great Ledger in a firm and beautiful hand.
-- =====================================================================

PRAGMA foreign_keys = ON;

BEGIN;

-- ---------------------------------------------------------------- RESIDENTS
INSERT INTO residents (id, name, species, title, sigil, favourite_food) VALUES
 (1, 'Sir Bartholomew Wigglesworth III', 'moth',           'Registrar-General',          '#', 'antique wool'),
 (2, 'The Trustees',                     'body corporate', 'a Body Corporate',           ' ', 'committee biscuits'),
 (3, 'Bloop',                            'gremlin',        'Esq. (self-styled)',         ';', 'semicolons'),
 (4, 'Baron Gerald',                     'goose',          'Baron (title unverified)',   'v', 'bread, the good kind'),
 (5, 'Mayor Mittens',                    'cat',            'Her Worship the Mayor',      '*', 'anything but soup'),
 (6, 'Mrs Quireworth',                   'proprietress',   'Proprietress of the Café',   'q', 'scones'),
 (7, 'Dusty',                            'moth',           'Lamp Inspector',             '.', 'dust'),
 (8, 'Flutter',                          'moth',           'Complaints Officer',         ',', 'lamp-warmth'),
 (9, 'Wick',                             'curator',        'Curator of the Museum',      'w', 'tea');

-- ---------------------------------------------------------------- PARCELS
--            code   name                          description                                                    gx  gy  gw  gh
INSERT INTO parcels (id, code, name, description, gx, gy, gw, gh) VALUES
 ( 1, 'PRC', 'The Porch',               'Home of the porch light. Moths gather; curfew is negotiated.',       0,  0, 10, 6),
 ( 2, 'FOY', 'The Foyer',               'Marble-effect lino. Ticket desk. Umbrella stand (contested).',      10,  0, 16, 6),
 ( 3, 'GFT', 'The Gift Shop',           'Pencils, postcards, a snow globe of a snow globe.',                 26,  0, 14, 6),
 ( 4, 'SEM', 'The Semicolon Shelf',     'A single shelf of decorative semicolons. Fewer each week.',         40,  0,  6, 6),
 ( 5, 'CAF', 'The Café',                'Scones, tea, and absolutely no soup.',                              46,  0, 16, 6),
 ( 6, 'CLK', 'The Cloakroom',           'Coats, hats, and one goose who will not leave.',                     0,  6, 10, 6),
 ( 7, 'GAL', 'The Grand Gallery',       'Where the exhibits hang. Also where Gerald walks to the pond.',     10,  6, 24, 6),
 ( 8, 'SUN', 'The Sunbeam',             'A warm rectangle of floor, 2pm to 4pm, weather permitting.',        34,  6,  8, 6),
 ( 9, 'HAL', 'Town Hall',               'Seat of municipal government. Soup-free since Decree No. 1.',       42,  6, 12, 6),
 (10, 'LFT', 'The Lift',                'Goes up. Goes down. Allegedly a goose.',                            54,  6,  8, 6),
 (11, 'PND', 'The Pond',                'Exists if Gerald won the election. The surveyor got wet, so: yes.',  0, 12, 16, 6),
 (12, 'BUR', 'Bloop''s Burrow',         'Under the stairs. Smells faintly of punctuation.',                  16, 12,  8, 6),
 (13, 'NOK', 'The Reading Nook',        'Armchairs, a windowsill, and Mrs Quireworth''s good cushion.',      24, 12, 12, 6),
 (14, 'LMP', 'The Lamp Alcove',         'One lamp. Several bonks.',                                          36, 12,  8, 6),
 (15, 'WIG', 'The Wigglesworth Chamber','Private chambers of the Registrar-General. Knock first.',           44, 12, 18, 6);

-- ---------------------------------------------------------------- ORIGINAL GRANT
-- On the founding of the Museum, all land vested in the Trustees.
INSERT INTO deeds (parcel_id, owner_id, valid_from, basis)
SELECT id, 2, '2026-01-01', 'grant' FROM parcels ORDER BY id;

-- ---------------------------------------------------------------- CONVEYANCES
-- Each transfer fires trg_transfer_convey, closing one deed and opening the next.
INSERT INTO transfers (parcel_id, from_id, to_id, transferred_on, price, currency, basis, note) VALUES
 ( 1, 2, 9, '2026-01-02',   1, 'IOUs',            'gift',       'For services to the porch light.'),
 (15, 2, 1, '2026-01-03', 300, 'buttons',         'purchase',   'A chamber befitting. Paid in full, in brass.'),
 (12, 2, 3, '2026-02-01', 412, 'semicolons',      'purchase',   'Paid in semicolons, several pre-chewed.'),
 ( 5, 2, 6, '2026-02-14',  40, 'crumbs',          'purchase',   'Crumbs of the finest scone. Valentine''s rate.'),
 (14, 2, 7, '2026-03-01',   3, 'lamp-oil',        'purchase',   'Three measures of lamp-oil, slightly warm.'),
 (13, 2, 6, '2026-03-15',  25, 'buttons',         'purchase',   'Includes the good cushion.'),
 ( 9, 2, 5, '2026-04-01',   0, 'buttons',         'gift',       'Civic endowment, upon inauguration.'),
 ( 6, 2, 4, '2026-05-05', 900, 'honks',           'honk',       'Consideration: nine hundred honks, delivered at volume.'),
 (14, 7, 8, '2026-06-10',   1, 'lamp-oil',        'settlement', 'Settlement of the Bonk Dispute (No. 6).'),
 ( 8, 2, 5, '2026-07-01',   0, 'sunbeam-minutes', 'annexation', 'Decree No. 7: "This sunbeam is now municipal."');

-- ---------------------------------------------------------------- EASEMENTS
INSERT INTO easements (parcel_id, holder_id, kind, purpose, granted_on) VALUES
 ( 7, 4, 'right of way',      'Gerald''s right of way to the pond. Honking optional, waddling mandatory.', '2026-05-06'),
 ( 2, 7, 'right of flight',   'Approach to the porch light.',                                           '2026-01-05'),
 ( 2, 8, 'right of flight',   'Approach to the porch light. Bonks permitted.',                          '2026-01-05'),
 ( 2, 1, 'right of flight',   'Stately approach to the porch light, at a dignified altitude.',          '2026-01-05'),
 (13, 5, 'right of sill',     'The windowsill, 2pm to 4pm, when the sunbeam visits.',                   '2026-04-02'),
 ( 3, 3, 'right of browsing', 'Looking only. No nibbling. Signed under protest.',                       '2026-03-21'),
 (11, 4, 'right of honk',     'May honk at the pond pending resolution of who owns it.',                '2026-11-08');

-- ---------------------------------------------------------------- DISPUTES
INSERT INTO disputes (id, parcel_id, claimant_id, respondent_id, grounds, filed_on) VALUES
 (1,  4, 3, 2, 'Adverse possession: has sat upon the shelf, openly and notoriously, eating its semicolons since March.', '2026-03-20'),
 (2, 11, 4, 2, 'The pond was promised in his election manifesto. Whether he won the election is itself in dispute.',     '2026-11-08'),
 (3, 10, 4, 2, 'It goes up. Geese go up. Therefore the lift is a goose, and a goose belongs to Gerald.',                   '2026-11-09'),
 (4,  8, 7, 5, 'Prior napping rights, February to June, uninterrupted except by Mittens.',                              '2026-07-02'),
 (5,  5, 5, 6, 'Soup served on the premises, contrary to Decree No. 1.',                                                  '2026-05-01'),
 (6, 14, 8, 7, 'Flutter bonked the lamp first and therefore holds bonked title.',                                        '2026-06-01'),
 (7, 12, 4, 3, 'The burrow is near the pond, and everything near the pond is Gerald''s.',                                 '2026-11-10'),
 (8, 15, 3, 1, 'The Registrar once dropped a semicolon in the Burrow, creating an implied contract.',                     '2026-08-01');

-- Rulings of the Registrar (each one written to the audit log by trigger).
UPDATE disputes SET status = 'dismissed',
       ruling = 'It was gazpacho, which the Registry holds to be a salad in a hurry.'           WHERE id = 5;
UPDATE disputes SET status = 'settled',
       ruling = 'Settled by conveyance of 2026-06-10 for one measure of lamp-oil.'               WHERE id = 6;
UPDATE disputes SET status = 'referred to the pond',
       ruling = 'Referred to the pond. The pond has not replied.'                                WHERE id = 7;
UPDATE disputes SET status = 'dismissed',
       ruling = 'Dismissed with dignity and a modicum of prejudice. The Registrar drops nothing.' WHERE id = 8;

COMMIT;
