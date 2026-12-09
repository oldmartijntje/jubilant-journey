-- | The tests for In re: Soup (test_court.hs; its module is Main). No test library, just base: each check
-- prints ok or FAIL, and any FAIL makes the exit code 1.
--
-- The important one is the politeness audit: hundreds of afternoons of
-- random counsel (some of it hissing), and every line the court says is
-- read for rudeness. Counsel may lose. Counsel may not be spoken to unkindly.
module Main (main) where

import Court
import Data.Char (toLower)
import Data.List (isInfixOf)
import System.Exit (exitFailure, exitSuccess)

check :: String -> Bool -> IO Bool
check name ok = do
  putStrLn ((if ok then "ok    " else "FAIL  ") ++ name)
  return ok

-- | A little linear congruential generator, so the random afternoons are
-- the same afternoons every time.
lcg :: Int -> Int
lcg x = (x * 1103515245 + 12345) `mod` 2147483648

vocabulary :: [String]
vocabulary =
  [ "present spoon", "present ladle", "present bowl", "present recipe", "present decree"
  , "call bloop", "call gerald", "call minestrone", "call clerk", "call mittens"
  , "object", "flatter", "offer fish", "offer cheese", "open curtains", "close curtains"
  , "cough", "bow", "hiss", "shout", "look", "status", "hint", "help", "rest", "concede"
  , "sing", "", "call flutter", "present teapot" ]

-- | A random afternoon: 30 commands picked from the vocabulary.
afternoon :: Int -> [String]
afternoon seed = take 30 (map pick (tail (iterate lcg seed)))
  where
    pick r = vocabulary !! ((r `div` 65536) `mod` length vocabulary)

afternoons :: [[String]]
afternoons = map afternoon [1 .. 400]

-- | Every court state passed through on the way through an afternoon.
states :: [String] -> [Court]
states = scanl next newCourt
  where
    next c x = fst (step c x)

lowerText :: [String] -> String
lowerText = map toLower . unwords

politeLossWords :: [String] -> Bool
politeLossWords out =
  let t = unwords out
  in "thanks counsel for a delightful afternoon" `isInfixOf` t
       && "The soup remains banned." `isInfixOf` t
       && "Biscuits are served." `isInfixOf` t

main :: IO ()
main = do
  let win = transcript walkthroughScript
      loss = transcript politeLossScript
      wonCourt = play walkthroughScript
      lostCourt = play politeLossScript
      allTexts = win : loss : map transcript afternoons
  results <- sequence
    [ check "the clock starts at noon" (clockText 0 == "12:00 pm")
    , check "a quarter past one is 1:15 pm" (clockText 5 == "1:15 pm")
    , check "the court rises at 4:00 pm" (clockText courtRises == "4:00 pm")
    , check "normalise drops the little words" (normalise "Call the Baron, please!" == ["call", "baron"])
    , check "normalise reads exhibit A as the spoon's way of being introduced"
        (normalise "Present exhibit A, the SPOON." == ["present", "spoon"])
    , check "wrap keeps to the width" (all ((<= 20) . length) (wrap 20 "the quick brown fox jumps over the lazy dog, then has some soup"))
    , check "wrap keeps every word" (words (unwords (wrap 20 "a bb ccc dddd eeeee")) == ["a", "bb", "ccc", "dddd", "eeeee"])
    , check "favour meter is ten wide" (take 35 (favourMeter 3) == "Favour of the court: [###.......] 3")
    , check "a new court is in session at noon" (phase newCourt == Hearing && clock newCourt == 0)
    , check "the walkthrough wins" (phase wonCourt == Won)
    , check "the walkthrough wins before four" (clock wonCourt < courtRises)
    , check "the walkthrough says ALLOWED" ("The appeal is ALLOWED." `isInfixOf` unwords win)
    , check "the polite loss loses" (phase lostCourt == Lost)
    , check "the polite loss is polite" (politeLossWords loss)
    , check "unknown words cost no time"
        (clock (play ["dance a jig", "?", "look", "help", "status", "hint"]) == 0)
    , check "sixteen coughs and the court rises" (phase (play (replicate 16 "cough")) == Lost)
    , check "fifteen coughs and it is still in session" (phase (play (replicate 15 "cough")) == Hearing)
    , check "Ms Tin makes a point at a quarter to one"
        (pending (play ["cough", "cough", "cough"]))
    , check "an objection to it is sustained"
        (favour (play ["cough", "cough", "cough", "object"]) == favour newCourt + 1)
    , check "an unanswered point costs favour"
        (favour (play ["flatter", "cough", "cough", "cough"]) == favour newCourt)
    , check "an objection to nothing is overruled, kindly"
        (favour (play ["object"]) == favour newCourt)
    , check "one fish is a courtesy, two would be a bribe"
        (favour (play ["offer fish", "offer fish"]) == favour newCourt + 2)
    , check "the minestrone is better in the sunbeam"
        (favour (play ["open curtains", "call minestrone"]) == favour newCourt + 4)
    , check "a lukewarm minestrone may be called again"
        ("minestrone" `notElem` witnesses (play ["call minestrone"]))
    , check "the court naps in the sunbeam, once"
        (dozing (play ["open curtains", "cough"]))
    , check "and a cough wakes it"
        (not (dozing (play ["open curtains", "cough", "cough"])))
    , check "a sleeping court hears nothing"
        (favour (play ["open curtains", "cough", "present spoon"]) == favour (play ["open curtains"]))
    , check "the decree waits for the clerk" (clock (play ["present decree"]) == 0)
    , check "Gerald expects a bow" (favour (play ["call gerald"]) == 0)
    , check "Gerald is moved by one" (favour (play ["bow", "call gerald"]) == favour newCourt + 2)
    , check "nothing changes once the court has risen"
        (let c = play ["concede"] in fst (step c "present spoon") == c)
    , check "running out of commands is a polite loss" (politeLossWords (transcript ["bow"]))
    , check "every line fits in 78 columns (400 random afternoons and both walkthroughs)"
        (all (all ((<= lineWidth) . length)) allTexts)
    , check "favour stays between 0 and 10, always"
        (all (\c -> favour c >= 0 && favour c <= 10) (concatMap states afternoons))
    , check "every afternoon ends before the clock passes four"
        (all (\c -> clock c <= courtRises) (concatMap states afternoons))
    , check "every lost afternoon ends politely, with biscuits"
        (and [ politeLossWords (transcript a) | a <- afternoons, phase (play a) == Lost ])
    , check "some random afternoons are lost (so the last check means something)"
        (length [ a | a <- afternoons, phase (play a) == Lost ] > 50)
    , check "the politeness audit: no rude word, ever"
        (not (or [ w `isInfixOf` lowerText t | t <- allTexts, w <- impoliteWords ]))
    ]
  let failed = length (filter not results)
  putStrLn ""
  if failed == 0
    then do
      putStrLn ("All " ++ show (length results) ++ " checks passed. The court thanks the tests.")
      exitSuccess
    else do
      putStrLn (show failed ++ " check(s) failed. The court is sure it was an accident.")
      exitFailure
