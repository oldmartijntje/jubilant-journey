#!/usr/bin/env python3
"""Wizard Wi-Fi: the Textual app (a window onto cauldron.Tower).

    pip install textual==1.0.0   (in CI only; the museum never installs it at home)
    python3 app.py

Keys: s stoke the fire, r stir with the Very Long Spoon, b turn Old Gurgle
off and on again, w wait a moment, q show the question the human answered,
x leave the tower. The buttons do the same. Time also passes by itself (a
moment a second), so do keep an eye on the lid.

All the story lives in cauldron.py, which has no Textual in it; this file
only draws it. Every Static here goes through Says, which remembers the plain
text it was given, so the tests can read the screen without guessing at how a
given Textual version stores its renderables. Text is passed as rich Text, so
a square bracket in the story is never mistaken for markup.
"""

from rich.text import Text
from textual.app import App, ComposeResult
from textual.binding import Binding
from textual.containers import Horizontal, Vertical
from textual.reactive import reactive
from textual.widgets import Button, Footer, Header, Log, ProgressBar, Static

import cauldron as story

BUTTON_KEYS = {"stoke": "s", "stir": "r", "reboot": "b", "wait": "w"}


class Says(Static):
    """A Static that remembers the plain text it shows."""

    def __init__(self, said: str = "", **kwargs) -> None:
        super().__init__(Text(said), **kwargs)
        self.said = said

    def say(self, said: str) -> None:
        self.said = said
        self.update(Text(said))


class WizardWifi(App):
    """Ambrose's study at the top of the tower, and Old Gurgle at the bottom."""

    TITLE = "Wizard Wi-Fi"
    SUB_TITLE = "the router is a cauldron (the human chose it)"

    CSS = """
    #top { height: 16; }
    #basement { width: 42; border: round $warning; padding: 0 1; }
    #study { width: 1fr; border: round $accent; padding: 0 1; }
    #art { height: 9; }
    #gurgle { height: auto; text-style: italic; }
    #runes { height: 1; text-style: bold; color: $success; }
    #runes.dark { color: $error; }
    #networks { height: auto; margin: 1 0; }
    #download { margin: 0 0 1 0; }
    #buttons { height: 3; }
    #buttons Button { margin: 0 1; }
    #diary { height: 1fr; border: round $primary; }
    #question { display: none; height: auto; border: double $success; padding: 0 1; }
    """

    BINDINGS = [
        Binding("s", "stoke", "Stoke"),
        Binding("r", "stir", "Stir"),
        Binding("b", "reboot", "Off & on again"),
        Binding("w", "wait", "Wait"),
        Binding("q", "question", "The question"),
        Binding("x", "quit", "Leave"),
    ]

    bars = reactive(0, init=False)

    def __init__(self, tick_seconds: float | None = 1.0) -> None:
        super().__init__()
        self.tick_seconds = tick_seconds
        self.tower = story.Tower()
        self._seen = 0
        self._ended = False

    def compose(self) -> ComposeResult:
        yield Header()
        with Horizontal(id="top"):
            with Vertical(id="basement"):
                yield Says(id="art")
                yield Says(id="gurgle")
            with Vertical(id="study"):
                yield Says(f"{story.WIZARD}. Downloading: {story.DOWNLOAD}.", id="who")
                yield Says(id="runes")
                yield Says("\n".join(story.networks()), id="networks")
                yield ProgressBar(total=story.PAGES, show_eta=False, id="download")
                yield Says(id="status")
        with Horizontal(id="buttons"):
            yield Button("Stoke (s)", id="stoke", variant="warning")
            yield Button("Stir (r)", id="stir", variant="primary")
            yield Button("Off & on again (b)", id="reboot", variant="error")
            yield Button("Wait (w)", id="wait")
        yield Log(id="diary")
        yield Says("\n".join(story.question_lines()), id="question")
        yield Footer()

    def on_mount(self) -> None:
        self.paint_tower()
        if self.tick_seconds:
            self.set_interval(self.tick_seconds, self.action_wait)

    # ---- drawing -------------------------------------------------------------
    def panel(self, widget_id: str) -> Says:
        return self.query_one(f"#{widget_id}", Says)

    def paint_tower(self) -> None:
        t = self.tower
        self.panel("art").say(t.art())
        self.panel("gurgle").say(f"{story.ROUTER}: \"{t.gurgle()}\"\n{t.steam()}")
        self.panel("runes").say(f"Signal: {t.signal_line()}")
        self.panel("status").say(t.status())
        self.query_one("#download", ProgressBar).update(progress=min(t.pages, story.PAGES))
        log = self.query_one("#diary", Log)
        for line in t.diary[self._seen:]:
            log.write_line(line)
        self._seen = len(t.diary)
        self.bars = t.bars
        if t.done and not self._ended:
            self._ended = True
            for line in story.ending_lines(t)[:2]:
                log.write_line(line)
            self.panel("question").display = True
            self.sub_title = "downloaded! (the router is a cauldron: the human chose it)"

    def watch_bars(self, old: int, new: int) -> None:
        self.panel("runes").set_class(new == 0, "dark")

    # ---- doing ---------------------------------------------------------------
    def _play_key(self, key: str) -> None:
        story.act(self.tower, key)
        self.paint_tower()

    def action_stoke(self) -> None:
        self._play_key("s")

    def action_stir(self) -> None:
        self._play_key("r")

    def action_reboot(self) -> None:
        self._play_key("b")

    def action_wait(self) -> None:
        if not self.tower.done:
            self._play_key("w")

    def action_question(self) -> None:
        question = self.panel("question")
        question.display = not question.display

    def on_button_pressed(self, event: Button.Pressed) -> None:
        key = BUTTON_KEYS.get(event.button.id or "")
        if key:
            self._play_key(key)


if __name__ == "__main__":
    WizardWifi().run()
