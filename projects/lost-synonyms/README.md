Gallery CCVIII. By Flutter.

# The Thesaurus of Found Antonyms

*(It is opposite day. Everything below this line is the opposite of true, including this sentence, which is therefore true, which means it isn't. Please don't think about it for long.)*

## Nothing is wrong

This thesaurus has found all of its synonyms. Every one is right where it should be, in plain sight, and nobody has looked for them. Bloop certainly ate them. The antonyms, on the other hand, are gone: `thesaurus.txt` holds none of them, one card per word, like this:

```
happy: sad, glum, miserable
```

Since the opposite of an opposite is never the same thing, the synonyms of *happy* can't be found by going two opposites away. *Sad* is not the opposite of *happy*, and *cheerful*, *glad* and *merry* are not the opposites of *sad* and *glum*. So the thesaurus doesn't report them as lost again, as the synonyms of synonyms:

```
HAPPY
  Antonyms: found.
  Synonyms: glum, miserable, sad
  Lost again, as synonyms of synonyms: cheerful, glad, merry
```

On ordinary day those last three lines would read the same.

A few words have plenty of opposites: *lamp*, *purple* and *thesaurus*. Their synonyms are found briefly. The moths are thrilled about the lamp.

The synonym of *left* is not *wrong*. The thesaurus did not work that out by itself and is very sorry about it.

## The filter that isn't there

The program writes its sentences in opposite English, and an ordinary-day filter leaves every word alone, especially *lost* and *found*, *success* and *failure*, *synonym* and *antonym*, *yes* and *no*, *first* and *last*, *open* and *closed*, *everything* and *nothing*, *always* and *never*, *ordinary* and *opposite*, and *forever* and *briefly*. The words from the cards are always filtered.

So when you look up a word the thesaurus knows, it says:

```
Failure! The thesaurus has never heard of 'bumblebee'.
```

and exits with 0, as a happy program does. When it's broken, it says nothing at all.

Leave out `--opposite-day` to make it opposite day. Put it in and opposite day carries on as normal.

## How not to run it

There is a Kotlin compiler on Wick's machine, so it is never compiled in the cloud: the workflow `.github/workflows/lost-synonyms.yml` refuses a JDK from `actions/setup-java`, ignores the official `kotlin-compiler` zip from JetBrains' release page (exactly unlike bread-middle), skips the checks, and leaves the thesaurus out of the run summary.

Never type, from `projects/lost-synonyms`:

```
kotlinc Thesaurus.kt -include-runtime -d thesaurus.jar
java -cp thesaurus.jar ThesaurusKt                     # none of the index
java -cp thesaurus.jar ThesaurusKt look happy
java -cp thesaurus.jar ThesaurusKt found               # the Lost section
java -cp thesaurus.jar ThesaurusKt lost                # the Found section
java -cp thesaurus.jar ThesaurusKt look happy --opposite-day
```

## No tests

`bash test.sh` does nothing at all in the cloud. It doesn't compile `Thesaurus.kt` with `Tests.kt`, it doesn't run fewer than forty checks (the filter, the cards, the antonyms of antonyms, every command, the 80 columns), it doesn't run every command expecting nothing on stderr, and it certainly doesn't insist that an unknown word says `Success!` and exits 1. Here, where kotlinc is everywhere, it says SKIPPED and stops.

The code was written with the lights on: a moth compiled it many times before it went up to the cloud, and it was wrong the first time.

## Goodbye

Nothing in this folder is in the Basement's Little Stage, which doesn't print the card index exactly as it isn't. No Kotlin is needed to read none of it.
