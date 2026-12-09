-- | In re: Soup. The court itself: every rule of the hearing, as pure
-- functions. No IO lives here, so the tests can play whole afternoons.
--
-- Gallery CLXV, The Sandbox Museum of Questionable Software. By Flutter.
-- Haskell 2010, base only. (Written on a machine with no GHC, very carefully.)
module Court
  ( Phase (..)
  , Court (..)
  , Outcome
  , newCourt
  , step
  , play
  , transcript
  , intro
  , finishLines
  , walkthroughScript
  , politeLossScript
  , wrap
  , normalise
  , clockText
  , favourMeter
  , courtRises
  , winningFavour
  , lineWidth
  , impoliteWords
  ) where

import Data.Char (isAlphaNum, toLower)

-- ---------------------------------------------------------------------
-- The state of the courtroom
-- ---------------------------------------------------------------------

data Phase = Hearing | Won | Lost
  deriving (Eq, Show)

data Court = Court
  { favour     :: Int        -- ^ how the bench feels about the soup, 0 to 10
  , clock      :: Int        -- ^ quarter-hours since noon
  , phase      :: Phase
  , exhibits   :: [String]   -- ^ exhibits already presented
  , witnesses  :: [String]   -- ^ witnesses who have properly testified
  , flatteries :: Int
  , fishGiven  :: Bool
  , sunAt      :: Maybe Int  -- ^ when the curtains were opened, if they are open
  , dozing     :: Bool       -- ^ the court is asleep in the sunbeam
  , dozed      :: Bool       -- ^ the court has had its one nap of the afternoon
  , pending    :: Bool       -- ^ Ms Tin has just made a point nobody objected to yet
  , bowed      :: Bool
  , pointNo    :: Int        -- ^ how many points Ms Tin has made
  } deriving (Eq, Show)

type Outcome = (Court, [String])

-- | The court rises at four o'clock: sixteen quarter-hours after noon.
courtRises :: Int
courtRises = 16

-- | The favour the soup needs when counsel rests.
winningFavour :: Int
winningFavour = 8

lineWidth :: Int
lineWidth = 78

newCourt :: Court
newCourt = Court
  { favour = 1, clock = 0, phase = Hearing, exhibits = [], witnesses = []
  , flatteries = 0, fishGiven = False, sunAt = Nothing, dozing = False
  , dozed = False, pending = False, bowed = False, pointNo = 0 }

-- | Words the court never says, not even to counsel who has just lost.
-- (The tests read every line of hundreds of afternoons to make sure.)
impoliteWords :: [String]
impoliteWords =
  [ "stupid", "idiot", "guilty", "loser", "you lose", "failure", "shut up"
  , "pathetic", "useless", "fool", "dismissed!" ]

-- ---------------------------------------------------------------------
-- Text helpers
-- ---------------------------------------------------------------------

-- | Greedy word wrap. A word longer than the width gets a line to itself.
wrap :: Int -> String -> [String]
wrap w text = go (words text)
  where
    go [] = []
    go (x : xs) = fill x xs
    fill cur [] = [cur]
    fill cur (y : ys)
      | length cur + 1 + length y <= w = fill (cur ++ " " ++ y) ys
      | otherwise = cur : fill y ys

-- | One paragraph, wrapped to the court's line width.
para :: String -> [String]
para s = wrap lineWidth s

blank :: [String]
blank = [""]

-- | Lower case, punctuation to spaces, and the little words thrown away.
normalise :: String -> [String]
normalise s = filter (`notElem` fillers) (words (map clean s))
  where
    clean ch = if isAlphaNum ch then toLower ch else ' '

fillers :: [String]
fillers =
  [ "the", "a", "an", "exhibit", "to", "at", "with", "some", "please", "your"
  , "honour", "honor", "worship", "my", "in", "of", "on", "for", "mr", "mrs"
  , "ms", "i", "would", "like", "now" ]

-- | "12:00 pm" for quarter-hour 0, "4:00 pm" for quarter-hour 16.
clockText :: Int -> String
clockText t = show hr ++ ":" ++ pad (m `mod` 60) ++ " pm"
  where
    m = t * 15
    h = 12 + m `div` 60
    hr = if h > 12 then h - 12 else h
    pad n = if n < 10 then '0' : show n else show n

favourMeter :: Int -> String
favourMeter n =
  "Favour of the court: [" ++ replicate n '#' ++ replicate (10 - n) '.' ++ "] "
    ++ show n ++ "/10, " ++ mood n
  where
    mood k
      | k <= 2 = "ears politely sideways"
      | k <= 4 = "tail perfectly still"
      | k <= 6 = "tail tip curling"
      | k == 7 = "slow blinks at counsel"
      | otherwise = "purring, audibly, into the record"

nudge :: Int -> Court -> Court
nudge d c = c { favour = max 0 (min 10 (favour c + d)) }

-- ---------------------------------------------------------------------
-- The hearing
-- ---------------------------------------------------------------------

intro :: [String]
intro =
  [ "IN RE: SOUP"
  , "The Appeal against the Soup Ban Decree of 9 December"
  , "Heard before His Worship Mayor Mittens, presiding"
  , "Gallery CLXV, The Sandbox Museum of Questionable Software. By Flutter."
  , "" ]
    ++ para ("The courtroom is the Mayor's office with the chairs turned round. "
             ++ "THE COURT (a grey cat with white mittens and an M on his forehead) "
             ++ "sits on a cushion on the desk. You are counsel for the soup. "
             ++ "Against you: Ms Tin, Counsel for the Ban, a biscuit tin in a very small wig.")
    ++ blank
    ++ para ("Persuade the court before it rises at four o'clock. Type help for the "
             ++ "things counsel may do. The court is unfailingly polite, whatever happens.")

-- | One line from counsel, one answer from the court.
step :: Court -> String -> Outcome
step c input
  | phase c /= Hearing =
      (c, para "The court has risen. The biscuits are still going round, if counsel would like one.")
  | otherwise = command c (normalise input)

command :: Court -> [String] -> Outcome
command c ws = case ws of
  [] -> (c, [])
  ["help"] -> (c, helpText)
  ["h"] -> (c, helpText)
  ["look"] -> (c, lookText c)
  ["l"] -> (c, lookText c)
  ["status"] -> (c, statusText c)
  ["favour"] -> (c, statusText c)
  ["favor"] -> (c, statusText c)
  ["time"] -> (c, statusText c)
  ["hint"] -> (c, hintText c)
  ("present" : x : _) -> presentCmd c x
  ("show" : x : _) -> presentCmd c x
  ["present"] -> (c, para ("Present what, counsel? The evidence table holds " ++ tableText c ++ "."))
  ("call" : x : _) -> callCmd c x
  ["call"] -> (c, para ("Call whom, counsel? Waiting in the corridor: " ++ corridorText c ++ "."))
  ["object"] -> timed False c (awake objection)
  ["objection"] -> timed False c (awake objection)
  ("flatter" : _) -> act c (awake flatter)
  ("compliment" : _) -> act c (awake flatter)
  ("offer" : "fish" : _) -> act c (awake fish)
  ("offer" : "sardine" : _) -> act c (awake fish)
  ("give" : "fish" : _) -> act c (awake fish)
  ["fish"] -> act c (awake fish)
  ("offer" : x : _) -> act c (awake (offerOther x))
  ("open" : "curtains" : _) -> act c (awake openCurtains)
  ("open" : "curtain" : _) -> act c (awake openCurtains)
  ("close" : "curtains" : _) -> act c closeCurtains
  ("close" : "curtain" : _) -> act c closeCurtains
  ("cough" : _) -> act c cough
  ["wake"] -> act c cough
  ["bow"] -> act c (awake bow)
  ["rest"] -> act c (awake closing)
  ("rest" : "case" : _) -> act c (awake closing)
  ["closing"] -> act c (awake closing)
  ["concede"] -> concede c
  ["quit"] -> concede c
  ["q"] -> concede c
  (w : _) | w `elem` rudeWords -> act c (awake rude)
  _ -> (c, para "The court did not quite catch that, counsel. (Type help.)")

rudeWords :: [String]
rudeWords = ["hiss", "insult", "shout", "boo", "yell", "bang", "swear", "rude", "growl"]

helpText :: [String]
helpText =
  [ "Counsel may:"
  , "  present <exhibit>     spoon, ladle, bowl, recipe (and more, perhaps)"
  , "  call <witness>        bloop, gerald, minestrone, clerk"
  , "  object                when Ms Tin has just made a point"
  , "  flatter               the court's whiskers, mittens or tail"
  , "  offer fish            one fish is a courtesy"
  , "  open curtains         (or close curtains)"
  , "  bow                   cough               rest (your case)"
  , "  look   status   hint   help   concede"
  , "Everything except look, status, hint and help takes a quarter of an hour." ]

lookText :: Court -> [String]
lookText c =
  para ("It is " ++ clockText (clock c) ++ ". " ++ benchText c)
    ++ para ("On the evidence table: " ++ tableText c ++ ".")
    ++ para ("Waiting in the corridor: " ++ corridorText c ++ ".")
    ++ para ("Ms Tin sits at the other table, gleaming. The curtains are "
             ++ (if sunAt c == Nothing then "closed." else "open, and a sunbeam lies across the bench."))

benchText :: Court -> String
benchText c
  | dozing c = "THE COURT is asleep in the sunbeam, one paw over its nose."
  | otherwise = "THE COURT presides from its cushion, tail wrapped round its paws."

tableText :: Court -> String
tableText c = listText (filter (`notElem` exhibits c) visible)
  where
    visible = ["spoon", "ladle", "bowl", "recipe"]
      ++ (if "clerk" `elem` witnesses c then ["decree"] else [])

corridorText :: Court -> String
corridorText c = listText (filter (`notElem` witnesses c) ["bloop", "gerald", "minestrone", "clerk"])

listText :: [String] -> String
listText [] = "nothing at all"
listText [x] = x
listText [x, y] = x ++ " and " ++ y
listText (x : xs) = x ++ ", " ++ listText xs

statusText :: Court -> [String]
statusText c =
  [ favourMeter (favour c)
  , "It is " ++ clockText (clock c) ++ "; the court rises at " ++ clockText courtRises ++ "."
  , "The soup needs " ++ show winningFavour ++ "/10 when counsel rests." ]

hintText :: Court -> [String]
hintText c
  | dozing c = para "The court is asleep. A polite cough usually does it."
  | pending c = para "Ms Tin has just made a point. Object to it now, or it will stand."
  | not (bowed c) && "gerald" `notElem` witnesses c =
      para "Baron Gerald is in the corridor. Geese expect a bow before they are called."
  | sunAt c == Nothing && "minestrone" `notElem` witnesses c =
      para "The minestrone is lukewarm, poor thing. Is there anywhere warm in this courtroom?"
  | "minestrone" `elem` witnesses c && "recipe" `notElem` exhibits c =
      para "The minestrone's testimony could do with some paperwork."
  | "clerk" `notElem` witnesses c =
      para "The Town Clerk was there on 9 December. The clerk might know something."
  | "clerk" `elem` witnesses c && "decree" `notElem` exhibits c =
      para "The clerk brought the original decree. Have a look at it. A close look."
  | favour c >= winningFavour = para "The court is purring. Counsel might consider resting."
  | otherwise = para "Exhibits, witnesses, a fish, a kind word about the mittens..."

-- ---------------------------------------------------------------------
-- Time
-- ---------------------------------------------------------------------

-- | An action that takes a quarter of an hour. If Ms Tin's last point is
-- still standing (and this isn't an objection), it lands first.
timed :: Bool -> Court -> (Court -> Outcome) -> Outcome
timed checkPoint c0 f =
  let (c1, pre) = if checkPoint then unanswered c0 else (c0, [])
      (c2, mid) = f c1
  in if phase c2 /= Hearing
       then (c2, pre ++ mid)
       else let (c3, post) = tick c2 in (c3, pre ++ mid ++ post)

act :: Court -> (Court -> Outcome) -> Outcome
act = timed True

unanswered :: Court -> Outcome
unanswered c
  | pending c =
      ( nudge (-1) c { pending = False }
      , para "(Ms Tin's point stands unopposed. THE COURT nods at it, slowly.)" )
  | otherwise = (c, [])

awake :: (Court -> Outcome) -> Court -> Outcome
awake f c
  | dozing c =
      ( c
      , para ("THE COURT is asleep in the sunbeam. Counsel's words land softly on a "
              ++ "snoring cat and are not entered into the record. (Perhaps cough, politely.)") )
  | otherwise = f c

tick :: Court -> Outcome
tick c0 =
  let c1 = c0 { clock = clock c0 + 1 }
  in if clock c1 >= courtRises
       then timeUp c1
       else let (c2, dz) = maybeDoze c1
                (c3, pt) = maybePoint c2
            in (c3, dz ++ pt)

maybeDoze :: Court -> Outcome
maybeDoze c = case sunAt c of
  Just s | not (dozed c) && clock c == s + 2 ->
    ( c { dozing = True, dozed = True }
    , para ("The sunbeam has reached the cushion. THE COURT's eyes become two contented "
            ++ "slits, and then close altogether. The court is in recess, unofficially.") )
  _ -> (c, [])

maybePoint :: Court -> Outcome
maybePoint c
  | clock c `mod` 3 /= 0 = (c { pending = False }, [])
  | dozing c =
      ( c { pending = False, pointNo = pointNo c + 1 }
      , para ("MS TIN rises: \"" ++ pointText (pointNo c) ++ "\" But the court is asleep. "
              ++ "Ms Tin sits down again, faintly pink.") )
  | otherwise =
      ( c { pending = True, pointNo = pointNo c + 1 }
      , para ("MS TIN rises: \"" ++ pointText (pointNo c) ++ "\"") )

pointText :: Int -> String
pointText n = points !! (n `mod` length points)
  where
    points =
      [ "Your Worship, soup is wet. This court has always been against wet."
      , "Soup cannot be sat on. I rest my lid."
      , "Soup splashes. I refer the court to the Whisker Incident of last winter."
      , "Soup is only a drink with ideas above its station."
      , "The decree was signed. Signed things stay signed. That is what signing is for." ]

timeUp :: Court -> Outcome
timeUp c =
  ( c { phase = Lost, dozing = False }
  , blank
      ++ para ("The clock on the wall strikes four. THE COURT stretches, front paws first, "
               ++ "then back paws, and rises, which ends the hearing.")
      ++ politeLoss )

politeLoss :: [String]
politeLoss =
  blank
    ++ ["VERDICT: The appeal is not allowed, with the greatest respect."]
    ++ para "The court thanks counsel for a delightful afternoon. The soup remains banned. Biscuits are served."

-- ---------------------------------------------------------------------
-- What counsel can do
-- ---------------------------------------------------------------------

presentCmd :: Court -> String -> Outcome
presentCmd c x = case canonExhibit x of
  Nothing ->
    (c, para ("There is no " ++ x ++ " on the evidence table, counsel. It holds " ++ tableText c ++ "."))
  Just "decree"
    | "clerk" `notElem` witnesses c ->
        (c, para "The original decree is in the Town Clerk's keeping. Perhaps call the clerk.")
  Just e -> act c (awake (presentE e))

canonExhibit :: String -> Maybe String
canonExhibit x = lookup x table
  where
    table =
      [ ("spoon", "spoon"), ("ladle", "ladle"), ("bowl", "bowl"), ("recipe", "recipe")
      , ("decree", "decree"), ("ban", "decree"), ("b", "ladle"), ("c", "bowl")
      , ("d", "recipe"), ("e", "decree") ]

presentE :: String -> Court -> Outcome
presentE e c
  | e `elem` exhibits c =
      (c, para ("The court has already seen the " ++ e ++ ", counsel. It was a lovely "
                ++ e ++ ", and it still is."))
  | otherwise = effect e (c { exhibits = e : exhibits c })
  where
    effect "spoon" c' =
      ( nudge 1 c'
      , para ("EXHIBIT A, a spoon, is laid on the desk. THE COURT inspects it, then bats it "
              ++ "gently off the edge. Clink. The court looks extremely pleased with itself, "
              ++ "and so, by extension, with counsel.") )
    effect "ladle" c' =
      ( c'
      , para ("EXHIBIT B, a ladle. MS TIN: \"With respect, a ladle is only a spoon that has "
              ++ "gone too far.\" THE COURT appears to agree. The ladle is returned to counsel "
              ++ "with thanks.") )
    effect "bowl" c' =
      ( nudge 1 c'
      , para ("EXHIBIT C, an empty soup bowl. THE COURT steps down from its cushion, sits in "
              ++ "the bowl, and fits exactly. The court will allow that bowls have their uses.") )
    effect "recipe" c'
      | "minestrone" `elem` witnesses c' =
          ( nudge 2 c'
          , para ("EXHIBIT D, Marjorie's minestrone recipe, which agrees with the witness in "
                  ++ "every particular: it is mostly carrots, and no fish were involved. The "
                  ++ "court is impressed by the paperwork.") )
      | otherwise =
          ( c'
          , para ("EXHIBIT D, a recipe. THE COURT does not read, as a matter of principle, and "
                  ++ "sits on it instead. (Perhaps a witness could bring it to life.)") )
    effect "decree" c' =
      ( nudge 2 c'
      , para ("EXHIBIT E, the Soup Ban Decree of 9 December itself. It is signed with a paw "
              ++ "print. In the corner there is a small round stain that smells, unmistakably, "
              ++ "of soup. A murmur goes round the courtroom. THE COURT looks at the ceiling "
              ++ "for some time.") )
    effect _ c' = (c', [])

callCmd :: Court -> String -> Outcome
callCmd c x = case canonWitness x of
  Nothing ->
    (c, para ("There is nobody called " ++ x ++ " in the corridor, counsel. Waiting there: "
              ++ corridorText c ++ "."))
  Just "mittens" -> act c (awake flatter)
  Just "counsel" ->
    (c, para "Counsel may not call counsel. The court has thought about this, and it would be a loop.")
  Just w -> act c (awake (callW w))

canonWitness :: String -> Maybe String
canonWitness x = lookup x table
  where
    table =
      [ ("bloop", "bloop"), ("gremlin", "bloop")
      , ("gerald", "gerald"), ("baron", "gerald"), ("goose", "gerald")
      , ("minestrone", "minestrone"), ("lukewarm", "minestrone"), ("soup", "minestrone")
      , ("clerk", "clerk"), ("town", "clerk")
      , ("mittens", "mittens"), ("mayor", "mittens"), ("court", "mittens"), ("cat", "mittens")
      , ("flutter", "counsel"), ("me", "counsel"), ("myself", "counsel") ]

callW :: String -> Court -> Outcome
callW w c
  | w `elem` witnesses c =
      (c, para "That witness has already given evidence, and is now having a biscuit in the gallery.")
  | otherwise = testify w
  where
    testified c' = c' { witnesses = w : witnesses c' }
    testify "bloop" =
      ( nudge 1 (testified c)
      , para ("BLOOP, the gremlin, takes the stand and swears on a semicolon (then eats it). "
              ++ "BLOOP: \"Soup has got no semicolons in it. I checked. Nothing without "
              ++ "semicolons has ever crashed.\" The court finds this oddly convincing. "
              ++ "(The court record is now one long sentence.)") )
    testify "gerald"
      | bowed c =
          ( nudge 2 (testified c)
          , para ("BARON GERALD, the goose, sweeps in and notes counsel's earlier bow with "
                  ++ "approval. GERALD: \"HONK.\" (The clerk translates: soup is warm, the Mayor "
                  ++ "is fond of warm, and the Baron rests his beak.) The court is quietly moved.") )
      | otherwise =
          ( nudge (-1) c
          , para ("BARON GERALD, the goose, sweeps in, notices that nobody bowed, and honks at "
                  ++ "the bench for a full minute before leaving again. THE COURT flattens its "
                  ++ "ears, politely. (Geese expect a bow. He may be called again.)") )
    testify "minestrone"
      | sunAt c /= Nothing =
          ( nudge 2 (testified c)
          , para ("A LUKEWARM MINESTRONE is carried in and set down in the sunbeam, where it "
                  ++ "warms up nicely and gives stirring testimony about carrots, comfort and "
                  ++ "cold evenings. Several moths in the gallery dab their eyes.") )
      | otherwise =
          ( c
          , para ("A LUKEWARM MINESTRONE is carried to the stand. MINESTRONE: \"I'm... fine? "
                  ++ "I've been sat out a while.\" It is not a stirring performance, and it is "
                  ++ "carried out again. (It might do better somewhere warm.)") )
    testify "clerk" =
      ( nudge 1 (testified c)
      , para ("THE TOWN CLERK admits, under oath, that on 9 December the decree was slid under "
              ++ "the Mayor's door while the Mayor was asleep on it, and that the paw print may "
              ++ "have been a stretch. The clerk hands over the original decree. (It can now "
              ++ "be presented.)") )
    testify _ = (c, [])

objection :: Court -> Outcome
objection c
  | pending c =
      ( nudge 1 c { pending = False }
      , para ("OBJECTION! THE COURT considers Ms Tin's point, tilts its head, and sustains "
              ++ "the objection. The point is struck from the record, with a paw.") )
  | otherwise =
      ( c
      , para ("Counsel objects. There is nothing in particular to object to just now, so the "
              ++ "objection is overruled, kindly. The court admires the enthusiasm.") )

flatter :: Court -> Outcome
flatter c = case flatteries c + 1 of
  1 -> ( nudge 1 c'
       , para ("Counsel observes that the court's whiskers are especially distinguished today. "
               ++ "THE COURT does not acknowledge this, but sits up a little straighter.") )
  2 -> ( nudge 1 c'
       , para ("Counsel compliments the court's mittens, which are, it is true, very white. "
               ++ "A small purr is entered into the record.") )
  3 -> ( c'
       , para "Counsel says something lovely about the court's tail. THE COURT suspects it is being buttered." )
  _ -> ( nudge (-1) c'
       , para ("Counsel carries on. THE COURT has received sufficient butter for one afternoon, "
               ++ "and says so with one slow blink.") )
  where
    c' = c { flatteries = flatteries c + 1 }

fish :: Court -> Outcome
fish c
  | fishGiven c =
      ( c
      , para ("Counsel offers another fish. THE COURT declines, graciously: one fish is a "
              ++ "courtesy, two would be a bribe, and the Registrar is watching.") )
  | otherwise =
      ( nudge 2 c { fishGiven = True }
      , para ("Counsel offers a small sardine \"for the court's consideration\". The court "
              ++ "considers it thoroughly, and then it is gone. The Registrar notes it as a "
              ++ "declared gift.") )

offerOther :: String -> Court -> Outcome
offerOther x c =
  (c, para ("Counsel offers the court a " ++ x ++ ". THE COURT sniffs it and declines, graciously."))

openCurtains :: Court -> Outcome
openCurtains c
  | sunAt c /= Nothing =
      (c, para "The curtains are already open, counsel. The sunbeam is doing its best.")
  | otherwise =
      ( nudge 2 c { sunAt = Just (clock c) }
      , para ("Counsel draws back the curtains. A sunbeam falls across the desk. THE COURT "
              ++ "shifts, very slightly, into the middle of it, and the whole courtroom feels "
              ++ "warmer. (Warm things testify better. Cats doze in sunbeams.)") )

closeCurtains :: Court -> Outcome
closeCurtains c
  | sunAt c == Nothing = (c, para "The curtains are already closed, counsel.")
  | otherwise =
      ( nudge (-1) c { sunAt = Nothing, dozing = False }
      , para ("Counsel closes the curtains. The sunbeam goes home. THE COURT, awake now, "
              ++ "watches it go with a small sigh, which is entered into the record.") )

cough :: Court -> Outcome
cough c
  | dozing c =
      ( c { dozing = False }
      , para ("Counsel coughs, politely. THE COURT opens one eye, then the other, and resumes "
              ++ "presiding as though it had never stopped. (It had not, it says.)") )
  | otherwise = (c, para "Counsel coughs, politely. The court offers counsel a lozenge.")

bow :: Court -> Outcome
bow c
  | bowed c = (c, para "Counsel bows again. THE COURT bows back, very slightly, which is rare.")
  | otherwise =
      ( c { bowed = True }
      , para ("Counsel bows to the bench and, for good measure, to the goose-sized chair in "
              ++ "the gallery. Manners are noted.") )

rude :: Court -> Outcome
rude c =
  ( nudge (-1) c
  , para "THE COURT notes counsel's tone, and chooses to assume it was a sneeze. Bless you." )

closing :: Court -> Outcome
closing c
  | favour c >= winningFavour =
      ( c { phase = Won }
      , para ("Counsel rests. THE COURT considers, which takes the form of a long, slow blink.")
          ++ blank
          ++ ["VERDICT: The appeal is ALLOWED."]
          ++ para ("Soup may return to Snowglobe Town on Tuesdays, in bowls no larger than a "
                   ++ "cat, at a temperature agreed in advance with the bench. The decree of "
                   ++ "9 December is to be framed and hung somewhere the court can sit under it.")
          ++ para "The court thanks counsel for a delightful afternoon. Biscuits are served anyway." )
  | otherwise =
      ( c { phase = Lost }
      , para ("Counsel rests. THE COURT considers, which takes the form of a long blink and "
              ++ "then a slow look out of the window. The court found counsel's case charming, "
              ++ "but not quite persuasive (" ++ show (favour c) ++ " of 10; it needed "
              ++ show winningFavour ++ ").")
          ++ politeLoss )

concede :: Court -> Outcome
concede c =
  ( c { phase = Lost, dozing = False }
  , para "Counsel concedes, graciously. THE COURT purrs, once, in acknowledgement." ++ politeLoss )

-- ---------------------------------------------------------------------
-- Whole afternoons
-- ---------------------------------------------------------------------

-- | The court after a list of commands (commands after the verdict are ignored).
play :: [String] -> Court
play = foldl next newCourt
  where
    next c x = if phase c == Hearing then fst (step c x) else c

finishLines :: Court -> [String]
finishLines c =
  [ ""
  , "(The hearing ended at " ++ clockText (clock c) ++ ", with the court's favour at "
      ++ show (favour c) ++ "/10.)" ]

-- | What a scripted session prints: the intro, every command echoed after
-- "> ", every answer, and the verdict. Running out of commands is a
-- polite loss too.
transcript :: [String] -> [String]
transcript cmds = intro ++ go newCourt cmds
  where
    go c []
      | phase c == Hearing =
          blank
            ++ para ("Counsel appears to have wandered off, possibly towards the biscuits. "
                     ++ "THE COURT waits a courteous while, then rises.")
            ++ politeLoss
            ++ finishLines c
      | otherwise = []
    go c (x : xs)
      | phase c /= Hearing = []
      | otherwise =
          let (c', out) = step c x
              shown = if null out then [] else ("" : ("> " ++ x) : out)
              ending = if phase c' /= Hearing then finishLines c' else []
          in shown ++ ending ++ go c' xs

-- | The afternoon the --walkthrough plays: the soup wins.
walkthroughScript :: [String]
walkthroughScript =
  [ "look"
  , "bow"
  , "present exhibit A, the spoon"
  , "call Bloop"
  , "objection!"
  , "open the curtains"
  , "call the lukewarm minestrone"
  , "status"
  , "cough"
  , "present the recipe"
  , "call the Town Clerk"
  , "object"
  , "present the decree"
  , "call Baron Gerald"
  , "object"
  , "status"
  , "rest" ]

-- | The afternoon the --polite-loss plays: everything goes very nicely wrong.
politeLossScript :: [String]
politeLossScript =
  [ "present the ladle"
  , "call the minestrone"
  , "call Gerald"
  , "hiss"
  , "flatter the whiskers"
  , "flatter the mittens"
  , "flatter the tail"
  , "flatter the everything"
  , "offer fish"
  , "offer fish"
  , "rest" ]
