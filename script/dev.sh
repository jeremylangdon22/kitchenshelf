#!/usr/bin/env bash
set -euo pipefail

# Timestamps reflect when awk processes each line, not exact emission time.
# Precision is sufficient for local dev correlation; don't rely on it for
# sub-second ordering.

export LOCAL_APP_PORT=3001

pnpm turbo dev 2>&1 | perl -lne '
  BEGIN {
    $| = 1;
    use POSIX qw(strftime);
    %colors = (
      api   => "\033[36m",
      app   => "\033[32m",
      www   => "\033[33m",
      admin => "\033[35m",
      ngrok => "\033[34m",
    );
    $reset = "\033[0m";
  }
  my $ts    = strftime("[%Y-%m-%dT%H:%M:%S]", localtime);
  my $color = $reset;
  for my $pkg (keys %colors) {
    if (index($_, "\@gourmise/$pkg") >= 0) { $color = $colors{$pkg}; last }
  }
  print "$ts $color$_$reset";
'
