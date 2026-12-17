package main

import (
	"math/rand"
	"strings"
	"testing"
)

func TestEveryLineRoundTrips(t *testing.T) {
	for _, line := range AllLines() {
		bytes, err := Encode(line)
		if err != nil {
			t.Fatalf("%q: %v", line, err)
		}
		back, err := Decode(strings.Join(bytes, " "))
		if err != nil || back != line {
			t.Fatalf("%q came back as %q (%v)", line, back, err)
		}
		if again, _ := Decode(strings.Join(bytes, "")); again != line {
			t.Fatalf("without spaces %q came back as %q", line, again)
		}
	}
}

func TestEveryPrintableByteRoundTrips(t *testing.T) {
	rng := rand.New(rand.NewSource(1987))
	for n := 0; n < 500; n++ {
		b := make([]byte, rng.Intn(70))
		for i := range b {
			b[i] = byte(32 + rng.Intn(95))
		}
		enc := MustEncode(string(b))
		for _, x := range enc {
			if len(x) != 8 || strings.Trim(x, "01") != "" {
				t.Fatalf("%q is not a byte", x)
			}
		}
		if got, err := Decode(strings.Join(enc, "\n ")); err != nil || got != string(b) {
			t.Fatalf("%q -> %q (%v)", b, got, err)
		}
	}
}

func TestKnownBytes(t *testing.T) {
	cases := map[byte]string{'A': "01000001", ' ': "00100000", 'z': "01111010", '~': "01111110", '0': "00110000"}
	for b, want := range cases {
		if Byte(b) != want {
			t.Errorf("%q: %s, want %s", b, Byte(b), want)
		}
	}
	if s, _ := Decode("01001101 01101111 01101110"); s != "Mon" {
		t.Errorf("Mon came back as %q", s)
	}
}

func TestDecodeRefusesNonsense(t *testing.T) {
	for _, bad := range []string{"0101", "01000001 2", "0100000x", "010000010"} {
		if _, err := Decode(bad); err == nil {
			t.Errorf("%q decoded", bad)
		}
	}
	if _, err := Encode("café"); err == nil {
		t.Error("the clock was made in 1987 and must not know é")
	}
	if _, err := Encode("ring\a"); err == nil {
		t.Error("a bell got into a line")
	}
}

func TestSquintGivesNumbersNotLetters(t *testing.T) {
	if got := Squint('a'); got != "64 + 32 + 1 = 97" {
		t.Errorf("a: %q", got)
	}
	if got := Squint('@'); got != "64" {
		t.Errorf("@: %q", got)
	}
	if got := Squint(0); got != "0" {
		t.Errorf("nul: %q", got)
	}
}

func TestTheFaceIsBCD(t *testing.T) {
	if got := FaceText(7*60 + 9); got != "0000 0111 : 0000 1001" {
		t.Errorf("07:09 shows %q", got)
	}
	if got := FaceText(23*60 + 59); got != "0010 0011 : 0101 1001" {
		t.Errorf("23:59 shows %q", got)
	}
	if Clock(-1) != "23:59" || Clock(7*60+23) != "07:23" {
		t.Error("Clock")
	}
}
