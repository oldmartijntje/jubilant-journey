! =====================================================================
!  THE ROYAL ALMANACK FOR DECEMBER 2026
!  Computed by the Astronomer Royal (a very old moth) at Wigglesworth
!  Hall Observatory, and set down in Fortran by
!  Sir Bartholomew Wigglesworth III.            Gallery CXXXV.
!
!  Free-form Fortran 2018. Build and run:
!     gfortran -std=f2018 -Wall -Wextra -pedantic -O2 -o almanack almanack.f90
!     ./almanack
!
!  reference.py is a line-for-line Python mirror. Every printed number is
!  rounded by hand to an integer, as FLOOR(x + 0.5), so that no digit on
!  the page depends on how a run-time library formats a real.
! =====================================================================

module almanack_constants
   use, intrinsic :: iso_fortran_env, only: dp => real64
   implicit none

   integer, parameter :: YEAR = 2026, MONTH = 12, NDAYS = 31
   integer, parameter :: WIDTH = 106          ! columns on the almanack page
   integer, parameter :: LAMP = 37            ! the porch lamp, in lunar percent
   integer, parameter :: CLOUD_SEED = 1752

   real(dp), parameter :: LAT = 52.0_dp       ! degrees north
   real(dp), parameter :: LON = -1.5_dp       ! degrees east (1.5 west)
   real(dp), parameter :: OBS_HOUR = 22.0_dp  ! the Astronomer Royal looks up at 22:00 GMT
   real(dp), parameter :: SYNODIC = 29.530588853_dp
   real(dp), parameter :: NEW_MOON_JD = 2451550.26_dp   ! 2000-01-06 18:14 GMT
   real(dp), parameter :: PI = 3.14159265358979323846_dp
   real(dp), parameter :: DEG = PI / 180.0_dp

   character(len=2), parameter :: WEEKDAYS(0:6) = &
      [character(len=2) :: 'SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']
   character(len=15), parameter :: PHASES(0:7) = [character(len=15) :: &
      'NEW MOON', 'WAXING CRESCENT', 'FIRST QUARTER', 'WAXING GIBBOUS', &
      'FULL MOON', 'WANING GIBBOUS', 'LAST QUARTER', 'WANING CRESCENT']
   character(len=9), parameter :: VERDICTS(0:3) = &
      [character(len=9) :: 'MURMURS', 'HONKS', 'MIGRATORY', 'SEVERE']
   character(len=14), parameter :: HEADINGS(0:3) = &
      [character(len=14) :: 'SOUTH', 'SOUTH BY GOOSE', 'IN CIRCLES', 'AT THE LAMP']
end module almanack_constants


module astronomy
   use almanack_constants
   implicit none

contains

   ! Julian Day Number of a Gregorian date (all operands positive here,
   ! so Fortran's truncating division agrees with Python's //).
   pure integer function jdn(y, m, d)
      integer, intent(in) :: y, m, d
      integer :: a, yy, mm
      a = (14 - m) / 12
      yy = y + 4800 - a
      mm = m + 12 * a - 3
      jdn = d + (153 * mm + 2) / 5 + 365 * yy + yy / 4 - yy / 100 + yy / 400 - 32045
   end function jdn

   ! Sunrise (sgn = -1) or sunset (sgn = +1) for day n after J2000, in
   ! GMT minutes after midnight, as a real. The sunrise equation.
   elemental real(dp) function sun_event(n, sgn)
      integer, intent(in) :: n
      real(dp), intent(in) :: sgn
      real(dp) :: jstar, m, mr, c, lam, transit, sindec, cosdec, cosw, w, event
      jstar = real(n, dp) - LON / 360.0_dp
      m = modulo(357.5291_dp + 0.98560028_dp * jstar, 360.0_dp)
      mr = m * DEG
      c = 1.9148_dp * sin(mr) + 0.0200_dp * sin(2.0_dp * mr) + 0.0003_dp * sin(3.0_dp * mr)
      lam = modulo(m + c + 180.0_dp + 102.9372_dp, 360.0_dp) * DEG
      transit = jstar + 0.0053_dp * sin(mr) - 0.0069_dp * sin(2.0_dp * lam)
      sindec = sin(lam) * sin(23.4397_dp * DEG)
      cosdec = sqrt(1.0_dp - sindec * sindec)
      cosw = (sin(-0.833_dp * DEG) - sin(LAT * DEG) * sindec) / (cos(LAT * DEG) * cosdec)
      w = acos(cosw) / DEG
      event = transit + sgn * w / 360.0_dp
      sun_event = (event - real(n, dp) + 0.5_dp) * 1440.0_dp
   end function sun_event

   ! Days since the last new moon, by plain synodic-month arithmetic.
   elemental real(dp) function moon_age(jd)
      real(dp), intent(in) :: jd
      moon_age = modulo(jd - NEW_MOON_JD, SYNODIC)
   end function moon_age

   ! Percent of the disc lit.
   elemental real(dp) function illumination(age)
      real(dp), intent(in) :: age
      illumination = 50.0_dp * (1.0_dp - cos(2.0_dp * PI * age / SYNODIC))
   end function illumination

   ! The one and only rounding rule: FLOOR(x + 0.5).
   elemental integer function rnd(x)
      real(dp), intent(in) :: x
      rnd = floor(x + 0.5_dp)
   end function rnd

   pure integer function verdict(honks)
      integer, intent(in) :: honks
      if (honks < 40) then
         verdict = 0
      else if (honks < 55) then
         verdict = 1
      else if (honks < 70) then
         verdict = 2
      else
         verdict = 3
      end if
   end function verdict

   ! 07:51
   pure function hhmm(mins) result(s)
      integer, intent(in) :: mins
      character(len=5) :: s
      write (s, '(i2.2, ":", i2.2)') mins / 60, mod(mins, 60)
   end function hhmm

   ! 8h08m or 16h16m (blank-padded on the right)
   pure function hm(mins) result(s)
      integer, intent(in) :: mins
      character(len=6) :: s
      write (s, '(i0, "h", i2.2, "m")') mins / 60, mod(mins, 60)
   end function hm

   ! 1ST 2ND 3RD 4TH ... 21ST 22ND 23RD ... 31ST (blank-padded on the right)
   pure function ordinal(d) result(s)
      integer, intent(in) :: d
      character(len=4) :: s
      character(len=2) :: suf
      select case (d)
      case (1, 21, 31)
         suf = 'ST'
      case (2, 22)
         suf = 'ND'
      case (3, 23)
         suf = 'RD'
      case default
         suf = 'TH'
      end select
      write (s, '(i0, a)') d, suf
   end function ordinal

   ! A line centred on the page, the odd space (if any) on the right.
   pure function centre(s) result(line)
      character(len=*), intent(in) :: s
      character(len=(WIDTH - len(s)) / 2 + len(s)) :: line
      line = repeat(' ', (WIDTH - len(s)) / 2) // s
   end function centre
end module astronomy


program almanack
   use almanack_constants
   use astronomy
   implicit none

   type :: night_t
      integer :: day = 0
      character(len=2) :: wd = '  '
      integer :: rise = 0, sset = 0      ! GMT minutes after midnight
      integer :: daylen = 0, night = 0   ! minutes; night runs to the next sunrise
      integer :: tenths = 0              ! moon age, tenths of a day
      integer :: illum = 0               ! percent of the disc lit
      integer :: phase = 0               ! index into PHASES
      integer :: oktas = 0               ! eighths of sky under cloud
      logical :: lamp = .false.          ! the porch lamp outshines the moon
      integer :: honks = 0, verdict = 0, heading = 0
      integer :: bloop = 0               ! hour Bloop is likeliest to eat a semicolon
   end type night_t

   type(night_t) :: nights(NDAYS)
   integer :: days(NDAYS), jds(NDAYS), ns(NDAYS)
   integer :: rise_m(NDAYS), set_m(NDAYS), next_m(NDAYS)
   real(dp) :: ages(NDAYS)
   integer :: blooph(0:23)
   integer :: d, h, cloud, first
   integer :: short, longn, fullest, darkest, loud, bh
   character(len=200) :: buf

   ! ---- the heavens, a whole month at a time (elemental + array syntax)
   first = jdn(YEAR, MONTH, 1)
   days = [(d, d = 1, NDAYS)]
   jds = first + days - 1
   ns = jds - 2451545
   rise_m = rnd(sun_event(ns, -1.0_dp))
   set_m = rnd(sun_event(ns, 1.0_dp))
   next_m = rnd(sun_event(ns + 1, -1.0_dp))
   ages = moon_age(real(jds, dp) - 0.5_dp + OBS_HOUR / 24.0_dp)

   nights%rise = rise_m
   nights%sset = set_m
   nights%daylen = set_m - rise_m
   nights%night = next_m + 1440 - set_m

   do concurrent (d = 1:NDAYS)
      nights(d)%day = d
      nights(d)%wd = WEEKDAYS(mod(jds(d) + 1, 7))
      nights(d)%tenths = rnd(ages(d) * 10.0_dp)
      nights(d)%illum = rnd(illumination(ages(d)))
      nights(d)%phase = mod(rnd(ages(d) / SYNODIC * 8.0_dp), 8)
   end do

   ! ---- the weather cannot be done concurrently: each night's cloud
   ! ---- follows from the last (the ZX81's own random number generator)
   cloud = CLOUD_SEED
   do d = 1, NDAYS
      cloud = mod(75 * cloud + 74, 65537)
      nights(d)%oktas = mod(cloud, 9)
   end do

   ! ---- the forecasts
   do concurrent (d = 1:NDAYS)
      nights(d)%lamp = LAMP * 8 > nights(d)%illum * (8 - nights(d)%oktas)
      nights(d)%honks = nights(d)%illum / 4 + (500 - nights(d)%daylen) &
                        + 2 * nights(d)%oktas + mod(7 * d, 11)
      nights(d)%verdict = verdict(nights(d)%honks)
      nights(d)%heading = mod(d + nights(d)%oktas, 4)
      nights(d)%bloop = mod((nights(d)%sset + nights(d)%night / 2 - 2 * nights(d)%illum) / 60, 24)
   end do

   do concurrent (h = 0:23)
      blooph(h) = count(nights%bloop == h)
   end do

   ! ---- the page
   call put(repeat('=', WIDTH))
   call put(centre('THE ROYAL ALMANACK'))
   call put(centre('FOR THE MONTH OF DECEMBER IN THE YEAR 2026'))
   call put(centre('COMPUTED BY THE ASTRONOMER ROYAL (A VERY OLD MOTH) AT WIGGLESWORTH HALL OBSERVATORY'))
   call put(centre('LATITUDE 52.0 N   LONGITUDE 1.5 W   ALL TIMES GMT   MOON OBSERVED AT 22:00 EACH NIGHT'))
   call put(repeat('=', WIDTH))
   call put('DATE    SUNRISE SUNSET  DAYLIGHT  MOON AGE  PHASE            LIGHT CLOUD  BRIGHTER  GERALD          BLOOP')
   call put('                                  (DAYS)                       (%) (8THS)           (HONKS)         (HOUR)')
   call put(repeat('-', WIDTH))

   do d = 1, NDAYS
      associate (nt => nights(d))
         write (buf, 100) nt%wd, nt%day, hhmm(nt%rise), hhmm(nt%sset), hm(nt%daylen), &
            nt%tenths / 10, mod(nt%tenths, 10), PHASES(nt%phase), nt%illum, nt%oktas, &
            merge('LAMP', 'MOON', nt%lamp), nt%honks, VERDICTS(nt%verdict), nt%bloop
      end associate
      call put(buf)
   end do
100 format (a2, 1x, i2, 3x, a5, 3x, a5, 3x, a5, 5x, i2, '.', i1, 4x, a15, 2x, &
            i3, 3x, i1, 5x, a4, 6x, i3, 1x, a9, 3x, i2.2, ':00')
   call put(repeat('-', WIDTH))

   ! ---- the notes, by array reduction
   short = minloc(nights%daylen, dim=1)
   longn = maxloc(nights%night, dim=1)
   fullest = maxloc(nights%illum, dim=1)
   darkest = minloc(nights%illum, dim=1)
   loud = maxloc(nights%honks, dim=1)
   bh = maxloc(blooph, dim=1) - 1        ! MAXLOC counts from 1, the hours from 0

   call put('NOTES OF THE ASTRONOMER ROYAL')
   call put('')
   write (buf, 200) trim(hm(nights(short)%daylen)), trim(ordinal(short)), &
      count(nights%daylen == nights(short)%daylen)
200 format ('  THE SHORTEST DAY (', a, ') FIRST FALLS ON THE ', a, '; ', i0, ' DAYS IN ALL ARE AS SHORT.')
   call put(buf)
   write (buf, 210) trim(hm(nights(longn)%night)), trim(ordinal(longn))
210 format ('  THE LONGEST NIGHT (', a, ') BEGINS AT SUNSET ON THE ', a, '.')
   call put(buf)
   write (buf, 220) trim(ordinal(fullest)), nights(fullest)%illum, trim(ordinal(darkest)), nights(darkest)%illum
220 format ('  THE MOON IS FULLEST ON THE ', a, ' (', i0, '%) AND DARKEST ON THE ', a, ' (', i0, '%).')
   call put(buf)
   write (buf, 230) LAMP, count(nights%lamp), NDAYS
230 format ('  THE PORCH LAMP (', i0, '% OF A FULL MOON) OUTSHINES THE MOON ON ', i0, ' NIGHTS OF ', i0, '.')
   call put(buf)
   write (buf, 240) trim(ordinal(loud)), nights(loud)%honks, trim(HEADINGS(nights(loud)%heading))
240 format ("  GERALD'S LOUDEST NIGHT IS THE ", a, ': ', i0, ' HONKS, HEADING ', a, '. HE WILL NOT ACTUALLY GO.')
   call put(buf)
   write (buf, 250) sum(nights%honks), count(nights%verdict >= 2)
250 format ('  GERALD HONKS ', i0, ' TIMES THIS MONTH IN ALL. MIGRATORY OR WORSE ON ', i0, ' NIGHTS.')
   call put(buf)
   write (buf, 260) bh, blooph(bh), NDAYS
260 format ('  BLOOP IS LIKELIEST TO EAT A SEMICOLON AT ', i2.2, ':00 (', i0, ' NIGHTS OF ', i0, &
            '). KEEP THEM INDOORS.')
   call put(buf)
   call put('')
   call put("  LIGHT: PERCENT OF THE MOON'S DISC LIT.  CLOUD: EIGHTHS OF SKY COVERED.  BRIGHTER: LAMP OR MOON,")
   call put('  AFTER CLOUD.  GERALD: MURMURS (<40), HONKS (<55), MIGRATORY (<70), SEVERE.')
   call put(repeat('=', WIDTH))
   call put('  GIVEN UNDER MY WING AND SEAL AT THE OBSERVATORY.       S.B.W. III, FOR THE ASTRONOMER ROYAL')
   call put('  *** END OF ALMANACK ***')

contains

   ! One line of the page, with no trailing blanks.
   subroutine put(line)
      character(len=*), intent(in) :: line
      write (*, '(a)') trim(line)
   end subroutine put

end program almanack
