-- | In re: Soup. An appeal against Mayor Mittens' soup ban, as a text
-- courtroom. You are counsel for the soup. You may lose, but only politely.
--
--   ./appeal                  play (reads commands from stdin; a pipe works too)
--   ./appeal --walkthrough    an afternoon that plays itself, and wins
--   ./appeal --polite-loss    an afternoon that plays itself, and loses nicely
--   ./appeal --help
--
-- Gallery CLXV, The Sandbox Museum of Questionable Software. By Flutter.
module Main (main) where

import Court
import System.Environment (getArgs)
import System.Exit (ExitCode (..), exitWith)
import System.IO

main :: IO ()
main = do
  hSetEncoding stdout utf8
  args <- getArgs
  case args of
    [] -> session
    ["--walkthrough"] -> putStr (unlines (transcript walkthroughScript))
    ["--polite-loss"] -> putStr (unlines (transcript politeLossScript))
    ["--help"] -> putStr usage
    ["-h"] -> putStr usage
    _ -> do
      hPutStr stderr ("The court does not recognise " ++ unwords args ++ ", counsel.\n" ++ usage)
      exitWith (ExitFailure 2)

usage :: String
usage = unlines
  [ "In re: Soup (Gallery CLXV, by Flutter)"
  , "  appeal                 play; commands are read from stdin, one per line"
  , "  appeal --walkthrough   watch an afternoon where the soup wins"
  , "  appeal --polite-loss   watch an afternoon where it loses, nicely"
  , "  appeal --help          this" ]

-- | In a terminal: a prompt and a conversation. From a pipe: the whole
-- input is a script, and the transcript echoes each command.
session :: IO ()
session = do
  tty <- hIsTerminalDevice stdin
  if tty
    then do
      putStr (unlines intro)
      putStrLn ""
      putStr (unlines (statusTextFor newCourt))
      loop newCourt
    else do
      input <- getContents
      putStr (unlines (transcript (lines (filter (/= '\r') input))))

statusTextFor :: Court -> [String]
statusTextFor c = [favourMeter (favour c)]

loop :: Court -> IO ()
loop c = do
  putStr "\ncounsel> "
  hFlush stdout
  eof <- isEOF
  if eof
    then do
      putStrLn ""
      putStr (unlines (transcriptEndFor c))
    else do
      line <- getLine
      let (c', out) = step c line
      putStr (unlines out)
      if phase c' /= Hearing
        then putStr (unlines (finishLines c'))
        else loop c'

-- | Stdin ran out mid-hearing: the same courteous ending a script gets.
transcriptEndFor :: Court -> [String]
transcriptEndFor c =
  [ "Counsel appears to have wandered off, possibly towards the biscuits."
  , "The court thanks counsel for a delightful afternoon."
  , "The soup remains banned. Biscuits are served." ]
    ++ finishLines c
