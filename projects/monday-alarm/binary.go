package main

import (
	"errors"
	"fmt"
	"strings"
)

// The clock cannot bring itself to say any of it out loud. It says it in
// binary, where it looks like a lot of nothing, and nobody can be cross with
// a lot of nothing. Every word is plain ASCII, one byte, eight bits, most
// significant first.

// Byte is one byte as the clock writes it: eight characters of 0 and 1.
func Byte(b byte) string {
	var s [8]byte
	for i := 0; i < 8; i++ {
		if b&(0x80>>i) != 0 {
			s[i] = '1'
		} else {
			s[i] = '0'
		}
	}
	return string(s[:])
}

// Encode turns a line into its bytes. Only printable ASCII is allowed: the
// clock was made in 1987 and has never heard of anything else.
func Encode(line string) ([]string, error) {
	out := make([]string, 0, len(line))
	for i := 0; i < len(line); i++ {
		c := line[i]
		if c < 32 || c > 126 {
			return nil, fmt.Errorf("byte %d (%#x) is not printable ASCII", i, c)
		}
		out = append(out, Byte(c))
	}
	return out, nil
}

// MustEncode is Encode for the clock's own lines, which the tests vouch for.
func MustEncode(line string) []string {
	out, err := Encode(line)
	if err != nil {
		panic(err)
	}
	return out
}

// Decode reads bytes back into words. Whitespace between bytes is optional;
// what is left must be a whole number of eight-bit groups of 0 and 1.
func Decode(bits string) (string, error) {
	clean := strings.Join(strings.Fields(bits), "")
	if len(clean)%8 != 0 {
		return "", errors.New("not a whole number of bytes")
	}
	var sb strings.Builder
	for i := 0; i < len(clean); i += 8 {
		var b byte
		for _, c := range clean[i : i+8] {
			b <<= 1
			switch c {
			case '1':
				b |= 1
			case '0':
			default:
				return "", fmt.Errorf("%q is not a bit", c)
			}
		}
		sb.WriteByte(b)
	}
	return sb.String(), nil
}

// Squint is what you see when you squint at a byte: its place values added
// up. Not the letter. Working out the letter is your job (or the sticker's).
func Squint(b byte) string {
	var parts []string
	for i := 7; i >= 0; i-- {
		if b&(1<<i) != 0 {
			parts = append(parts, fmt.Sprint(1<<i))
		}
	}
	if len(parts) == 0 {
		return "0"
	}
	if len(parts) == 1 {
		return parts[0]
	}
	return fmt.Sprintf("%s = %d", strings.Join(parts, " + "), b)
}

// BCD is one decimal digit as the clock face shows it: four LEDs, 8 4 2 1.
func BCD(d int) [4]bool {
	return [4]bool{d&8 != 0, d&4 != 0, d&2 != 0, d&1 != 0}
}

// FaceText is the clock face as plain 0s and 1s, for reader mode: "0000 0111 : 0000 1001".
func FaceText(minute int) string {
	h, m := minute/60, minute%60
	d := []int{h / 10, h % 10, m / 10, m % 10}
	var p []string
	for _, x := range d {
		s := ""
		for _, on := range BCD(x) {
			if on {
				s += "1"
			} else {
				s += "0"
			}
		}
		p = append(p, s)
	}
	return p[0] + " " + p[1] + " : " + p[2] + " " + p[3]
}

// Clock is a time in plain digits (only reader mode and the confession use it).
func Clock(minute int) string {
	minute = ((minute % 1440) + 1440) % 1440
	return fmt.Sprintf("%02d:%02d", minute/60, minute%60)
}
