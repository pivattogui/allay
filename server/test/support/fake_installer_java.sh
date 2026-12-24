#!/bin/sh
# Fake `java` for loader installer tests. `java -jar <installer> --installServer`
# runs the downloaded "installer" as a shell script in the working directory,
# so each test serves a script that lays out what the real installer would.
# `-version` answers as Java 21, which JavaRegistry probes before using it.
if [ "$1" = "-version" ]; then
  echo 'openjdk version "21.0.1"' >&2
  exit 0
fi

if [ "$1" = "-jar" ] && [ "$3" = "--installServer" ]; then
  exec sh "$2"
fi

echo "unexpected arguments: $*"
exit 2
